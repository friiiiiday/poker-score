"""
扑克积分后端 - FastAPI + SQLite + WebSocket
"""
import asyncio
import json
import time
from datetime import datetime
from typing import Dict, List, Optional, Set
from contextlib import asynccontextmanager

import aiosqlite
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel


# 数据库路径
DB_PATH = "poker.db"

# WebSocket 连接管理
class ConnectionManager:
    def __init__(self):
        # room_id -> {websocket: user_id}
        self.active_connections: Dict[str, Dict[WebSocket, str]] = {}

    async def connect(self, websocket: WebSocket, room_id: str, user_id: str):
        await websocket.accept()
        if room_id not in self.active_connections:
            self.active_connections[room_id] = {}
        self.active_connections[room_id][websocket] = user_id

    def disconnect(self, websocket: WebSocket, room_id: str):
        if room_id in self.active_connections:
            self.active_connections[room_id].pop(websocket, None)
            if not self.active_connections[room_id]:
                del self.active_connections[room_id]

    async def broadcast(self, room_id: str, message: dict):
        if room_id in self.active_connections:
            data = json.dumps(message)
            disconnected = []
            for websocket in self.active_connections[room_id]:
                try:
                    await websocket.send_text(data)
                except:
                    disconnected.append(websocket)
            for ws in disconnected:
                self.disconnect(ws, room_id)


manager = ConnectionManager()


# 数据库初始化
async def init_db():
    async with aiosqlite.connect(DB_PATH) as db:
        await db.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                openid TEXT PRIMARY KEY,
                nickname TEXT,
                avatar TEXT,
                created_at INTEGER
            );
            
            CREATE TABLE IF NOT EXISTS rooms (
                room_id TEXT PRIMARY KEY,
                name TEXT,
                code TEXT UNIQUE,
                admin_id TEXT,
                status TEXT DEFAULT 'waiting',
                created_at INTEGER,
                ended_at INTEGER
            );
            
            CREATE TABLE IF NOT EXISTS room_members (
                room_id TEXT,
                user_id TEXT,
                nickname TEXT,
                avatar TEXT,
                score INTEGER DEFAULT 0,
                joined_at INTEGER,
                PRIMARY KEY (room_id, user_id)
            );
            
            CREATE TABLE IF NOT EXISTS transfers (
                transfer_id TEXT PRIMARY KEY,
                room_id TEXT,
                from_user TEXT,
                from_name TEXT,
                to_user TEXT,
                to_name TEXT,
                amount INTEGER,
                created_at INTEGER
            );
        """)
        await db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(title="扑克积分 API", lifespan=lifespan)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# 请求模型
class LoginRequest(BaseModel):
    code: str
    nickname: str
    avatar: str


class CreateRoomRequest(BaseModel):
    admin_id: str
    name: Optional[str] = None
    nickname: str
    avatar: str


class JoinRoomRequest(BaseModel):
    code: str
    user_id: str
    nickname: str
    avatar: str


class EnterRoomRequest(BaseModel):
    """面对面进房间"""
    code: str
    user_id: str
    nickname: str
    avatar: str


class StartRoomRequest(BaseModel):
    room_id: str
    user_id: str


class EndRoomRequest(BaseModel):
    room_id: str
    user_id: str


class KickMemberRequest(BaseModel):
    """踢出成员"""
    room_id: str
    user_id: str
    member_id: str


class TransferRequest(BaseModel):
    room_id: str
    from_user: str
    from_name: str
    to_user: str
    to_name: str
    amount: int


# 工具函数
def generate_id() -> str:
    return f"{int(time.time() * 1000000)}"


def generate_room_code() -> str:
    return f"{int(time.time()) % 1000000:06d}"


# API 路由
@app.post("/api/login")
async def login(req: LoginRequest):
    """登录（简化版，实际需要调用微信 API）"""
    openid = req.code or generate_id()
    now = int(time.time())
    
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            INSERT INTO users (openid, nickname, avatar, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(openid) DO UPDATE SET nickname = ?, avatar = ?
        """, (openid, req.nickname, req.avatar, now, req.nickname, req.avatar))
        await db.commit()
    
    return {"openid": openid, "nickname": req.nickname, "avatar": req.avatar}


@app.post("/api/room/create")
async def create_room(req: CreateRoomRequest):
    """创建房间"""
    room_id = generate_id()
    code = generate_room_code()
    now = int(time.time())
    
    async with aiosqlite.connect(DB_PATH) as db:
        # 创建房间
        await db.execute("""
            INSERT INTO rooms (room_id, name, code, admin_id, status, created_at)
            VALUES (?, ?, ?, ?, 'waiting', ?)
        """, (room_id, req.name, code, req.admin_id, now))
        
        # 管理员加入房间
        await db.execute("""
            INSERT INTO room_members (room_id, user_id, nickname, avatar, score, joined_at)
            VALUES (?, ?, ?, ?, 0, ?)
        """, (room_id, req.admin_id, req.nickname, req.avatar, now))
        
        await db.commit()
    
    return {"room_id": room_id, "code": code}


@app.post("/api/room/join")
async def join_room(req: JoinRoomRequest):
    """加入房间"""
    async with aiosqlite.connect(DB_PATH) as db:
        # 查找房间
        cursor = await db.execute(
            "SELECT room_id, status FROM rooms WHERE code = ?", (req.code,)
        )
        room = await cursor.fetchone()
        
        if not room:
            raise HTTPException(status_code=404, detail="房间不存在")
        
        room_id, status = room
        
        if status != "waiting":
            raise HTTPException(status_code=400, detail="游戏已开始，无法加入")
        
        now = int(time.time())
        
        # 加入房间
        await db.execute("""
            INSERT OR IGNORE INTO room_members (room_id, user_id, nickname, avatar, score, joined_at)
            VALUES (?, ?, ?, ?, 0, ?)
        """, (room_id, req.user_id, req.nickname, req.avatar, now))
        
        await db.commit()
    
    return {"room_id": room_id}


@app.post("/api/room/enter")
async def enter_room(req: EnterRoomRequest):
    """面对面进房间 - 输入4位数字，不存在则创建"""
    async with aiosqlite.connect(DB_PATH) as db:
        # 查找房间
        cursor = await db.execute(
            "SELECT room_id, status, admin_id FROM rooms WHERE code = ?", (req.code,)
        )
        room = await cursor.fetchone()
        
        now = int(time.time())
        
        if room:
            # 房间存在，加入
            room_id, status, admin_id = room
            
            if status == "ended":
                raise HTTPException(status_code=400, detail="房间已结束")
            
            # 加入房间
            await db.execute("""
                INSERT OR IGNORE INTO room_members (room_id, user_id, nickname, avatar, score, joined_at)
                VALUES (?, ?, ?, ?, 0, ?)
            """, (room_id, req.user_id, req.nickname, req.avatar, now))
            
            await db.commit()
            
            return {"room_id": room_id, "is_new": False, "is_admin": False}
        else:
            # 房间不存在，创建新房间
            room_id = generate_id()
            
            await db.execute("""
                INSERT INTO rooms (room_id, name, code, admin_id, status, created_at)
                VALUES (?, ?, ?, ?, 'waiting', ?)
            """, (room_id, f"房间{req.code}", req.code, req.user_id, now))
            
            # 创建者加入房间
            await db.execute("""
                INSERT INTO room_members (room_id, user_id, nickname, avatar, score, joined_at)
                VALUES (?, ?, ?, ?, 0, ?)
            """, (room_id, req.user_id, req.nickname, req.avatar, now))
            
            await db.commit()
            
            return {"room_id": room_id, "is_new": True, "is_admin": True}


@app.post("/api/room/start")
async def start_room(req: StartRoomRequest):
    """开始游戏"""
    async with aiosqlite.connect(DB_PATH) as db:
        # 检查是否是管理员
        cursor = await db.execute(
            "SELECT admin_id FROM rooms WHERE room_id = ?", (req.room_id,)
        )
        room = await cursor.fetchone()
        
        if not room:
            raise HTTPException(status_code=404, detail="房间不存在")
        
        if room[0] != req.user_id:
            raise HTTPException(status_code=403, detail="只有管理员可以开始游戏")
        
        # 更新状态
        await db.execute(
            "UPDATE rooms SET status = 'playing' WHERE room_id = ?", (req.room_id,)
        )
        await db.commit()
    
    # 广播开始消息
    await manager.broadcast(req.room_id, {"type": "start", "data": {"room_id": req.room_id}})
    
    return {"success": True}


@app.post("/api/room/kick")
async def kick_member(req: KickMemberRequest):
    """踢出成员"""
    async with aiosqlite.connect(DB_PATH) as db:
        # 检查是否是管理员
        cursor = await db.execute(
            "SELECT admin_id, status FROM rooms WHERE room_id = ?", (req.room_id,)
        )
        room = await cursor.fetchone()
        
        if not room:
            raise HTTPException(status_code=404, detail="房间不存在")
        
        if room[0] != req.user_id:
            raise HTTPException(status_code=403, detail="只有管理员可以踢人")
        
        if room[1] != "waiting":
            raise HTTPException(status_code=400, detail="游戏已开始，无法踢人")
        
        # 不能踢自己
        if req.member_id == req.user_id:
            raise HTTPException(status_code=400, detail="不能踢出自己")
        
        # 删除成员
        await db.execute(
            "DELETE FROM room_members WHERE room_id = ? AND user_id = ?",
            (req.room_id, req.member_id)
        )
        await db.commit()
    
    # 广播踢人消息
    await manager.broadcast(req.room_id, {"type": "kick", "data": {"user_id": req.member_id}})
    
    return {"success": True}


@app.post("/api/room/end")
async def end_room(req: EndRoomRequest):
    """结束游戏"""
    async with aiosqlite.connect(DB_PATH) as db:
        # 检查是否是管理员
        cursor = await db.execute(
            "SELECT admin_id FROM rooms WHERE room_id = ?", (req.room_id,)
        )
        room = await cursor.fetchone()
        
        if not room:
            raise HTTPException(status_code=404, detail="房间不存在")
        
        if room[0] != req.user_id:
            raise HTTPException(status_code=403, detail="只有管理员可以结束游戏")
        
        now = int(time.time())
        
        # 更新状态
        await db.execute(
            "UPDATE rooms SET status = 'ended', ended_at = ? WHERE room_id = ?",
            (now, req.room_id)
        )
        await db.commit()
    
    # 广播结束消息
    await manager.broadcast(req.room_id, {"type": "end", "data": {"room_id": req.room_id}})
    
    return {"success": True}


@app.get("/api/room/info")
async def get_room_info(room_id: str = Query(...)):
    """获取房间信息"""
    async with aiosqlite.connect(DB_PATH) as db:
        # 获取房间信息
        cursor = await db.execute("""
            SELECT room_id, name, code, admin_id, status, created_at, ended_at
            FROM rooms WHERE room_id = ?
        """, (room_id,))
        room = await cursor.fetchone()
        
        if not room:
            raise HTTPException(status_code=404, detail="房间不存在")
        
        room_data = {
            "room_id": room[0],
            "name": room[1],
            "code": room[2],
            "admin_id": room[3],
            "status": room[4],
            "created_at": room[5],
            "ended_at": room[6]
        }
        
        # 获取成员
        cursor = await db.execute("""
            SELECT user_id, nickname, avatar, score
            FROM room_members WHERE room_id = ?
            ORDER BY joined_at
        """, (room_id,))
        members = await cursor.fetchall()
        
        members_data = [
            {
                "user_id": m[0],
                "nickname": m[1],
                "avatar": m[2],
                "score": m[3]
            }
            for m in members
        ]
    
    return {"room": room_data, "members": members_data}


@app.post("/api/transfer")
async def do_transfer(req: TransferRequest):
    """转账"""
    async with aiosqlite.connect(DB_PATH) as db:
        # 检查房间状态
        cursor = await db.execute(
            "SELECT status FROM rooms WHERE room_id = ?", (req.room_id,)
        )
        room = await cursor.fetchone()
        
        if not room:
            raise HTTPException(status_code=404, detail="房间不存在")
        
        if room[0] != "playing":
            raise HTTPException(status_code=400, detail="游戏未开始或已结束")
        
        now = int(time.time())
        transfer_id = generate_id()
        
        # 记录转账
        await db.execute("""
            INSERT INTO transfers (transfer_id, room_id, from_user, from_name, to_user, to_name, amount, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (transfer_id, req.room_id, req.from_user, req.from_name, req.to_user, req.to_name, req.amount, now))
        
        # 更新积分
        await db.execute(
            "UPDATE room_members SET score = score - ? WHERE room_id = ? AND user_id = ?",
            (req.amount, req.room_id, req.from_user)
        )
        await db.execute(
            "UPDATE room_members SET score = score + ? WHERE room_id = ? AND user_id = ?",
            (req.amount, req.room_id, req.to_user)
        )
        
        await db.commit()
    
    # 广播转账消息
    await manager.broadcast(req.room_id, {
        "type": "transfer",
        "data": {
            "transfer_id": transfer_id,
            "room_id": req.room_id,
            "from_user": req.from_user,
            "from_name": req.from_name,
            "to_user": req.to_user,
            "to_name": req.to_name,
            "amount": req.amount,
            "created_at": now
        }
    })
    
    return {"success": True}


@app.get("/api/transfer/history")
async def get_transfer_history(room_id: str = Query(...)):
    """获取转账历史"""
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute("""
            SELECT transfer_id, room_id, from_user, from_name, to_user, to_name, amount, created_at
            FROM transfers WHERE room_id = ?
            ORDER BY created_at DESC
        """, (room_id,))
        transfers = await cursor.fetchall()
        
        transfers_data = [
            {
                "transfer_id": t[0],
                "room_id": t[1],
                "from_user": t[2],
                "from_name": t[3],
                "to_user": t[4],
                "to_name": t[5],
                "amount": t[6],
                "created_at": t[7]
            }
            for t in transfers
        ]
    
    return {"transfers": transfers_data}


@app.get("/api/user/history")
async def get_user_history(user_id: str = Query(...)):
    """获取用户历史"""
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute("""
            SELECT r.room_id, r.name, r.status, r.created_at, r.ended_at, rm.score
            FROM rooms r
            JOIN room_members rm ON r.room_id = rm.room_id
            WHERE rm.user_id = ?
            ORDER BY r.created_at DESC
        """, (user_id,))
        history = await cursor.fetchall()
        
        history_data = [
            {
                "room_id": h[0],
                "name": h[1],
                "status": h[2],
                "created_at": h[3],
                "ended_at": h[4],
                "score": h[5]
            }
            for h in history
        ]
    
    return {"history": history_data}


@app.get("/api/user/stats")
async def get_user_stats(user_id: str = Query(...)):
    """获取用户统计"""
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT COALESCE(SUM(score), 0) FROM room_members WHERE user_id = ?", (user_id,)
        )
        total_score = (await cursor.fetchone())[0]
        
        cursor = await db.execute(
            "SELECT COUNT(*) FROM room_members WHERE user_id = ?", (user_id,)
        )
        total_games = (await cursor.fetchone())[0]
    
    return {"total_score": total_score, "total_games": total_games}


@app.get("/api/room/current")
async def get_current_room(user_id: str = Query(...)):
    """获取当前进行中的房间"""
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute("""
            SELECT rm.room_id FROM room_members rm
            JOIN rooms r ON rm.room_id = r.room_id
            WHERE rm.user_id = ? AND r.status IN ('waiting', 'playing')
            LIMIT 1
        """, (user_id,))
        room = await cursor.fetchone()
    
    return {"room_id": room[0] if room else None}


# WebSocket
@app.websocket("/ws/{room_id}")
async def websocket_endpoint(websocket: WebSocket, room_id: str, user_id: str = Query(...)):
    """WebSocket 连接"""
    await manager.connect(websocket, room_id, user_id)
    
    try:
        # 广播用户加入
        await manager.broadcast(room_id, {"type": "join", "data": {"user_id": user_id}})
        
        while True:
            # 等待消息（保持连接）
            data = await websocket.receive_text()
            # 可以处理客户端发来的消息
    except WebSocketDisconnect:
        manager.disconnect(websocket, room_id)
        # 广播用户离开
        await manager.broadcast(room_id, {"type": "leave", "data": {"user_id": user_id}})


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8080)
