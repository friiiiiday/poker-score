# 扑克积分小程序

## 项目结构

```
poker-score/
├── backend/          # Go 后端
│   ├── main.go       # 主程序
│   └── go.mod        # Go 模块
└── miniprogram/      # 微信小程序
    ├── app.js
    ├── app.json
    ├── app.wxss
    └── pages/
```

## 后端启动

```bash
cd ~/Desktop/code/poker-score/backend

# 创建虚拟环境（可选）
python3 -m venv venv
source venv/bin/activate

# 安装依赖
pip install -r requirements.txt

# 运行
python main.py
```

后端会在 `http://localhost:8080` 启动。

## 小程序启动

1. 打开微信开发者工具
2. 导入项目：`~/Desktop/code/poker-score/miniprogram`
3. AppID 使用测试号或填入你的 AppID
4. 点击编译即可运行

## 功能说明

### 创建房间
1. 点击"创建房间"
2. 可选填写房间名称
3. 生成 6 位房间码
4. 等待其他人加入
5. 管理员点击"开始游戏"

### 加入房间
1. 点击"加入房间"
2. 输入 6 位房间码
3. 进入房间等待开始

### 转账
1. 游戏开始后，点击"转账"
2. 选择接收人（可多选）
3. 输入每人转账金额
4. 确认转账

### 结束游戏
- 管理员点击"结束游戏"
- 自动保存历史记录

## 部署到服务器

### 上传到服务器
```bash
scp -r backend user@your-server:/path/to/app/
```

### 运行
```bash
cd /path/to/app/backend
pip install -r requirements.txt
python main.py
```

### 使用 systemd 管理（推荐）
创建 `/etc/systemd/system/poker-score.service`：
```ini
[Unit]
Description=Poker Score API
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/path/to/app/backend
ExecStart=/path/to/app/backend/venv/bin/python main.py
Restart=always

[Install]
WantedBy=multi-user.target
```

然后：
```bash
sudo systemctl enable poker-score
sudo systemctl start poker-score
```

### 修改小程序服务器地址
编辑 `miniprogram/app.js`，修改 `serverUrl`：
```javascript
serverUrl: 'https://your-domain.com'
```

## 注意事项

1. 小程序需要配置合法域名（生产环境）
2. WebSocket 需要使用 wss://（生产环境）
3. 微信登录需要配置 AppID 和 AppSecret（生产环境）
