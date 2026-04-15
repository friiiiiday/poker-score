// pages/index/index.js
const app = getApp()

Page({
  data: {
    userInfo: null,
    stats: {
      total_games: 0,
      total_score: 0
    },
    currentRoom: null,
    history: []
  },

  onLoad() {
    this.checkLogin()
  },

  onShow() {
    if (app.globalData.openid) {
      this.setData({ userInfo: app.globalData.userInfo })
      this.loadStats()
      this.loadHistory()
      this.loadCurrentRoom()
    }
  },

  checkLogin() {
    if (app.globalData.openid) {
      this.setData({ userInfo: app.globalData.userInfo })
    }
  },

  handleLogin() {
    app.login().then(() => {
      this.setData({ userInfo: app.globalData.userInfo })
      this.loadStats()
      this.loadHistory()
      this.loadCurrentRoom()
    }).catch(err => {
      wx.showToast({ title: '登录失败', icon: 'error' })
    })
  },

  loadStats() {
    wx.request({
      url: `${app.globalData.serverUrl}/api/user/stats`,
      data: { user_id: app.globalData.openid },
      success: (res) => {
        this.setData({ stats: res.data })
      }
    })
  },

  loadHistory() {
    wx.request({
      url: `${app.globalData.serverUrl}/api/user/history`,
      data: { user_id: app.globalData.openid },
      success: (res) => {
        const history = res.data.history.map(item => ({
          ...item,
          timeText: this.formatTime(item.created_at)
        }))
        this.setData({ history })
      }
    })
  },

  loadCurrentRoom() {
    wx.request({
      url: `${app.globalData.serverUrl}/api/room/current`,
      data: { user_id: app.globalData.openid },
      success: (res) => {
        if (res.data.room_id) {
          this.getRoomInfo(res.data.room_id)
        } else {
          this.setData({ currentRoom: null })
        }
      }
    })
  },

  getRoomInfo(roomId) {
    wx.request({
      url: `${app.globalData.serverUrl}/api/room/info`,
      data: { room_id: roomId },
      success: (res) => {
        this.setData({ currentRoom: res.data.room })
      }
    })
  },

  formatTime(timestamp) {
    const date = new Date(timestamp * 1000)
    return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
  },

  enterRoom() {
    wx.showModal({
      title: '面对面开始游戏',
      content: '输入4位数字，其他人输入相同数字即可加入',
      editable: true,
      placeholderText: '例如: 1234',
      success: (res) => {
        if (res.confirm && res.content) {
          const code = res.content.trim()
          if (!/^\d{4}$/.test(code)) {
            wx.showToast({ title: '请输入4位数字', icon: 'error' })
            return
          }
          this.doEnterRoom(code)
        }
      }
    })
  },

  doEnterRoom(code) {
    wx.showLoading({ title: '进入中...' })
    wx.request({
      url: `${app.globalData.serverUrl}/api/room/enter`,
      method: 'POST',
      data: {
        code: code,
        user_id: app.globalData.openid,
        nickname: app.globalData.userInfo.nickName,
        avatar: app.globalData.userInfo.avatarUrl
      },
      success: (res) => {
        wx.hideLoading()
        if (res.data.room_id) {
          if (res.data.is_new) {
            wx.showToast({ title: '已创建房间', icon: 'success' })
          }
          wx.navigateTo({
            url: `/pages/room/room?room_id=${res.data.room_id}`
          })
        } else {
          wx.showToast({ title: res.data.detail || '进入失败', icon: 'error' })
        }
      },
      fail: () => {
        wx.hideLoading()
        wx.showToast({ title: '网络错误', icon: 'error' })
      }
    })
  },

  enterCurrentRoom() {
    if (this.data.currentRoom) {
      wx.navigateTo({
        url: `/pages/room/room?room_id=${this.data.currentRoom.room_id}`
      })
    }
  },

  viewHistory(e) {
    const roomId = e.currentTarget.dataset.roomId
    wx.navigateTo({ url: `/pages/history-detail/history-detail?room_id=${roomId}` })
  }
})
