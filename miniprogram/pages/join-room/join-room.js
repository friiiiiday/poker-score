// pages/join-room/join-room.js
const app = getApp()

Page({
  data: {
    code: '',
    focusIndex: 0
  },

  onLoad() {
    if (!app.checkLogin()) return
  },

  onCodeInput(e) {
    const index = e.currentTarget.dataset.index
    const value = e.detail.value
    let code = this.data.code
    
    // 更新对应位置的数字
    code = code.padEnd(6, ' ')
    code = code.substring(0, index) + value + code.substring(index + 1)
    code = code.replace(/\s/g, '')
    
    this.setData({ code })
    
    // 自动跳到下一个输入框
    if (value && index < 5) {
      this.setData({ focusIndex: index + 1 })
    }
  },

  joinRoom() {
    if (this.data.code.length !== 6) {
      wx.showToast({ title: '请输入完整房间码', icon: 'error' })
      return
    }

    wx.showLoading({ title: '加入中...' })

    wx.request({
      url: `${app.globalData.serverUrl}/api/room/join`,
      method: 'POST',
      data: {
        code: this.data.code,
        user_id: app.globalData.openid,
        nickname: app.globalData.userInfo.nickName,
        avatar: app.globalData.userInfo.avatarUrl
      },
      success: (res) => {
        wx.hideLoading()
        if (res.data.room_id) {
          wx.redirectTo({
            url: `/pages/room/room?room_id=${res.data.room_id}`
          })
        } else {
          wx.showToast({ title: res.data.error || '加入失败', icon: 'error' })
        }
      },
      fail: () => {
        wx.hideLoading()
        wx.showToast({ title: '加入失败', icon: 'error' })
      }
    })
  }
})
