// pages/transfer/transfer.js
const app = getApp()

Page({
  data: {
    roomId: '',
    members: [],
    selectedMembers: [],
    selectedNames: {},
    amount: 0
  },

  onLoad(options) {
    this.setData({ roomId: options.room_id })
    this.loadMembers()
  },

  loadMembers() {
    wx.request({
      url: `${app.globalData.serverUrl}/api/room/info`,
      data: { room_id: this.data.roomId },
      success: (res) => {
        // 过滤掉自己
        const members = res.data.members.filter(m => m.user_id !== app.globalData.openid)
        this.setData({ members })
      }
    })
  },

  toggleMember(e) {
    const userId = e.currentTarget.dataset.userId
    const nickname = e.currentTarget.dataset.nickname
    const selectedMembers = [...this.data.selectedMembers]
    const selectedNames = { ...this.data.selectedNames }
    
    const index = selectedMembers.indexOf(userId)
    if (index > -1) {
      selectedMembers.splice(index, 1)
      delete selectedNames[userId]
    } else {
      selectedMembers.push(userId)
      selectedNames[userId] = nickname
    }
    
    this.setData({ selectedMembers, selectedNames })
  },

  onAmountInput(e) {
    const amount = parseInt(e.detail.value) || 0
    this.setData({ amount })
  },

  setAmount(e) {
    const amount = e.currentTarget.dataset.amount
    this.setData({ amount })
  },

  confirmTransfer() {
    const { selectedMembers, selectedNames, amount } = this.data
    
    if (selectedMembers.length === 0) {
      wx.showToast({ title: '请选择接收人', icon: 'error' })
      return
    }
    
    if (amount <= 0) {
      wx.showToast({ title: '请输入金额', icon: 'error' })
      return
    }

    wx.showLoading({ title: '转账中...' })

    // 逐个转账
    const promises = selectedMembers.map(userId => {
      return new Promise((resolve, reject) => {
        wx.request({
          url: `${app.globalData.serverUrl}/api/transfer`,
          method: 'POST',
          data: {
            room_id: this.data.roomId,
            from_user: app.globalData.openid,
            from_name: app.globalData.userInfo.nickName,
            to_user: userId,
            to_name: selectedNames[userId],
            amount: amount
          },
          success: (res) => {
            if (res.data.success) {
              resolve()
            } else {
              reject(res.data.detail || '转账失败')
            }
          },
          fail: () => reject('网络错误')
        })
      })
    })

    Promise.all(promises).then(() => {
      wx.hideLoading()
      wx.showToast({ title: '转账成功', icon: 'success' })
      setTimeout(() => {
        wx.navigateBack()
      }, 1500)
    }).catch((err) => {
      wx.hideLoading()
      wx.showToast({ title: err, icon: 'error' })
    })
  }
})
