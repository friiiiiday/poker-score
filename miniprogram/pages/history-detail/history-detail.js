// pages/history-detail/history-detail.js
const app = getApp()

Page({
  data: {
    roomId: '',
    room: {},
    members: [],
    transfers: [],
    timeText: ''
  },

  onLoad(options) {
    this.setData({ roomId: options.room_id })
    this.loadRoomInfo()
    this.loadTransfers()
  },

  loadRoomInfo() {
    wx.request({
      url: `${app.globalData.serverUrl}/api/room/info`,
      data: { room_id: this.data.roomId },
      success: (res) => {
        const { room, members } = res.data
        const timeText = this.formatTime(room.created_at)
        this.setData({ room, members, timeText })
      }
    })
  },

  loadTransfers() {
    wx.request({
      url: `${app.globalData.serverUrl}/api/transfer/history`,
      data: { room_id: this.data.roomId },
      success: (res) => {
        const transfers = res.data.transfers.map(item => ({
          ...item,
          timeText: this.formatTime(item.created_at)
        }))
        this.setData({ transfers })
      }
    })
  },

  formatTime(timestamp) {
    const date = new Date(timestamp * 1000)
    return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
  }
})
