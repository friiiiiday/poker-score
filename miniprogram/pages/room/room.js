// pages/room/room.js
const app = getApp()

Page({
  data: {
    roomId: '',
    room: {},
    members: [],
    transfers: [],
    isAdmin: false
  },

  socketTask: null,

  onLoad(options) {
    if (!app.checkLogin()) return
    
    this.setData({ roomId: options.room_id })
    this.loadRoomInfo()
    this.connectWebSocket()
  },

  onUnload() {
    if (this.socketTask) {
      this.socketTask.close()
    }
  },

  loadRoomInfo() {
    wx.request({
      url: `${app.globalData.serverUrl}/api/room/info`,
      data: { room_id: this.data.roomId },
      success: (res) => {
        const { room, members } = res.data
        this.setData({
          room,
          members,
          isAdmin: room.admin_id === app.globalData.openid
        })
        this.loadTransfers()
      }
    })
  },

  loadTransfers() {
    wx.request({
      url: `${app.globalData.serverUrl}/api/transfer/history`,
      data: { room_id: this.data.roomId },
      success: (res) => {
        this.setData({ transfers: res.data.transfers })
      }
    })
  },

  connectWebSocket() {
    const wsUrl = app.globalData.serverUrl.replace('http://', 'ws://').replace('https://', 'wss://')
    this.socketTask = wx.connectSocket({
      url: `${wsUrl}/ws/${this.data.roomId}?user_id=${app.globalData.openid}`,
      success: () => {
        console.log('WebSocket connected')
      }
    })

    wx.onSocketMessage((res) => {
      const msg = JSON.parse(res.data)
      this.handleSocketMessage(msg)
    })
  },

  handleSocketMessage(msg) {
    switch (msg.type) {
      case 'join':
      case 'leave':
      case 'kick':
      case 'transfer':
        this.loadRoomInfo()
        break
      case 'start':
        wx.showToast({ title: '游戏开始', icon: 'success' })
        this.loadRoomInfo()
        break
      case 'end':
        wx.showToast({ title: '游戏结束', icon: 'success' })
        this.loadRoomInfo()
        break
    }
  },

  kickMember(e) {
    const userId = e.currentTarget.dataset.userId
    const nickname = e.currentTarget.dataset.nickname
    
    wx.showModal({
      title: '确认移除',
      content: `确定要移除 ${nickname} 吗？`,
      success: (res) => {
        if (res.confirm) {
          wx.request({
            url: `${app.globalData.serverUrl}/api/room/kick`,
            method: 'POST',
            data: {
              room_id: this.data.roomId,
              user_id: app.globalData.openid,
              member_id: userId
            },
            success: (res) => {
              if (res.data.success) {
                wx.showToast({ title: '已移除', icon: 'success' })
                this.loadRoomInfo()
              } else {
                wx.showToast({ title: res.data.detail || '移除失败', icon: 'error' })
              }
            }
          })
        }
      }
    })
  },

  startGame() {
    wx.request({
      url: `${app.globalData.serverUrl}/api/room/start`,
      method: 'POST',
      data: {
        room_id: this.data.roomId,
        user_id: app.globalData.openid
      },
      success: (res) => {
        if (res.data.success) {
          wx.showToast({ title: '游戏开始', icon: 'success' })
          this.loadRoomInfo()
        } else {
          wx.showToast({ title: res.data.detail || '开始失败', icon: 'error' })
        }
      }
    })
  },

  doTransfer() {
    wx.navigateTo({
      url: `/pages/transfer/transfer?room_id=${this.data.roomId}`
    })
  },

  endGame() {
    wx.showModal({
      title: '确认结束',
      content: '确定要结束游戏吗？',
      success: (res) => {
        if (res.confirm) {
          wx.request({
            url: `${app.globalData.serverUrl}/api/room/end`,
            method: 'POST',
            data: {
              room_id: this.data.roomId,
              user_id: app.globalData.openid
            },
            success: (res) => {
              if (res.data.success) {
                wx.showToast({ title: '游戏结束', icon: 'success' })
                this.loadRoomInfo()
              } else {
                wx.showToast({ title: res.data.detail || '结束失败', icon: 'error' })
              }
            }
          })
        }
      }
    })
  },

  goBack() {
    wx.redirectTo({ url: '/pages/index/index' })
  }
})
