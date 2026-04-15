// app.js
App({
  globalData: {
    userInfo: null,
    openid: null,
    serverUrl: 'http://192.168.31.120:8080'
  },

  onLaunch() {
    // 检查登录状态
    const userInfo = wx.getStorageSync('userInfo')
    const openid = wx.getStorageSync('openid')
    if (userInfo && openid) {
      this.globalData.userInfo = userInfo
      this.globalData.openid = openid
    }
  },

  // 登录
  login() {
    return new Promise((resolve, reject) => {
      // 尝试获取用户信息（真机可用）
      wx.getUserProfile({
        desc: '用于展示用户信息',
        success: (res) => {
          const userInfo = res.userInfo
          this.doLogin(userInfo.nickName, userInfo.avatarUrl, resolve, reject)
        },
        fail: (err) => {
          // 游客模式或用户拒绝，使用模拟数据
          console.log('getUserProfile 失败，使用模拟数据:', err)
          const mockName = `玩家${Math.floor(Math.random() * 10000)}`
          const mockAvatar = 'https://mmbiz.qpic.cn/mmbiz/icTdbqWNOwNRna42FI242Lcia07jQodd2FJGIYQfG0LAJGFxM4FbnQP6yfMxBgJ0F3YRqJCJ1aPAK2dQagdusBZg/0'
          this.doLogin(mockName, mockAvatar, resolve, reject)
        }
      })
    })
  },

  // 实际登录请求
  doLogin(nickname, avatar, resolve, reject) {
    wx.request({
      url: `${this.globalData.serverUrl}/api/login`,
      method: 'POST',
      data: {
        code: `user_${Date.now()}`,
        nickname: nickname,
        avatar: avatar
      },
      success: (res) => {
        if (res.data.openid) {
          this.globalData.openid = res.data.openid
          this.globalData.userInfo = {
            nickName: nickname,
            avatarUrl: avatar
          }
          wx.setStorageSync('openid', res.data.openid)
          wx.setStorageSync('userInfo', this.globalData.userInfo)
          resolve(res.data)
        } else {
          reject(res.data)
        }
      },
      fail: reject
    })
  },

  // 检查登录
  checkLogin() {
    if (!this.globalData.openid) {
      wx.navigateTo({
        url: '/pages/index/index'
      })
      return false
    }
    return true
  }
})
