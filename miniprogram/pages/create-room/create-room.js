// pages/create-room/create-room.js
const app = getApp()

Page({
  data: {
    name: '',
    roomCode: '',
    roomId: '',
    members: [],
    adminId: ''
  },

  onLoad() {
    if (!app.checkLogin()) return
  },

  onNameInput(e) {
    this.setData({ name: e.detail.value })
  },

  createRoom() {
    wx.showLoading({ title: '创建中...' })
    
    wx.request({
      url: `${app.globalData.serverUrl}/api/room/create`,
      method: 'POST',
      data: {
        admin_id: app.globalData.openid,
        name: this.data.name,
        nickname: app.globalData.userInfo.nickName,
        avatar: app.globalData.userInfo.avatarUrl
      },
      success: (res) => {
        wx.hideLoading()
        if (res.data.room_id) {
          this.setData({
            roomId: res.data.room_id,
            roomCode: res.data.code,
            adminId: app.globalData.openid,
            members: [{
              user_id: app.globalData.openid,
              nickname: app.globalData.userInfo.nickName,
              avatar: app.globalData.userInfo.avatarUrl
            }]
          })
          // 轮询获取成员
          this.startPolling()
        }
      },
      fail: () => {
        wx.hideLoading()
        wx.showToast({ title: '创建失败', icon: 'error' })
      }
    })
  },

  startPolling() {
    this.pollTimer = setInterval(() => {
      this.loadMembers()
    }, 2000)
  },

  stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  },

  loadMembers() {
    wx.request({
      url: `${app.globalData.serverUrl}/api/room/info`,
      data: { room_id: this.data.roomId },
      success: (res) => {
        if (res.data.members) {
          this.setData({ members: res.data.members })
        }
      }
    })
  },

  startGame() {
    wx.showLoading({ title: '开始中...' })
    
    wx.request({
      url: `${app.globalData.serverUrl}/api/room/start`,
      method: 'POST',
      data: {
        room_id: this.data.roomId,
        user_id: app.globalData.openid
      },
      success: (res) => {
        wx.hideLoading()
        if (res.data.success) {
          this.stopPolling()
          wx.redirectTo({
            url: `/pages/room/room?room_id=${this.data.roomId}`
          })
        } else {
          wx.showToast({ title: res.data.error || '开始失败', icon: 'error' })
        }
      },
      fail: () => {
        wx.hideLoading()
        wx.showToast({ title: '开始失败', icon: 'error' })
      }
    })
  },

  onUnload() {
    this.stopPolling()
  }
})
