const fundService = require('./fund.service')
const { uploadFundCampaignAsset } = require('../../services/r2.service')
const {
  deliverNotificationToUser,
  deliverNotificationToUsers,
  getNearbyFundAlertUserIds,
} = require('../../services/notification-delivery.service')

/**
 * GET /api/fund/categories
 */
const getCategories = async (req, res) => {
  try {
    const categories = await fundService.getCategories()
    return res.status(200).json({ success: true, data: { categories } })
  } catch (error) {
    console.error('Get categories error:', error)
    return res
      .status(500)
      .json({ success: false, message: 'Failed to load categories' })
  }
}

/**
 * POST /api/fund/campaign/create
 */
const createCampaign = async (req, res) => {
  try {
    const {
      title,
      description,
      target_amount,
      category_id,
      image_url,
      urgency,
      end_date,
    } = req.body

    let resolvedImageUrl = image_url
    const proofUrls = []

    if (req.files?.campaign_image?.[0]) {
      resolvedImageUrl = await uploadFundCampaignAsset(
        req.files.campaign_image[0],
        'fund/images'
      )
    }

    if (req.files?.campaign_proof?.[0]) {
      const proofUrl = await uploadFundCampaignAsset(
        req.files.campaign_proof[0],
        'fund/proofs'
      )
      proofUrls.push(proofUrl)
    }

    if (!title || !description || !target_amount) {
      return res.status(400).json({
        success: false,
        message: 'Title, description, and target amount are required',
      })
    }

    if (parseFloat(target_amount) < 100) {
      return res.status(400).json({
        success: false,
        message: 'Minimum target amount is ₹100',
      })
    }

    const campaign = await fundService.createCampaign(req.user.id, {
      title,
      description,
      target_amount,
      category_id,
      image_url: resolvedImageUrl,
      documents_url: proofUrls,
      urgency,
      end_date,
    })

    const nearbyUserIds = await getNearbyFundAlertUserIds({
      latitude: campaign?.latitude,
      longitude: campaign?.longitude,
      sourceUserId: req.user.id,
      excludeUserId: req.user.id,
      radiusKm: 50,
    })

    if (nearbyUserIds.length > 0) {
      await deliverNotificationToUsers({
        io: req.app.get('io'),
        userIds: nearbyUserIds,
        type: 'fund_campaign',
        title: 'New fundraising campaign nearby',
        message: `${title} campaign was created within 50km of your location`,
        data: {
          campaign_id: campaign.id,
          campaign_title: title,
          city: campaign?.city || null,
        },
      })
    }

    const io = req.app.get('io')
    if (io) {
      nearbyUserIds.forEach((userId) => {
        io.to(`user:${userId}`).emit('fund:new_campaign', {
          ...campaign,
          creator_name: req.user.name,
        })
      })
      io.emit('dashboard:refresh')
      io.emit('leaderboard:refresh')
    }

    return res.status(201).json({
      success: true,
      message: 'Campaign created successfully',
      data: { campaign },
    })
  } catch (error) {
    console.error('Create campaign error:', error)
    return res.status(error.message.includes('similar') ? 409 : 500).json({
      success: false,
      message: error.message || 'Failed to create campaign',
    })
  }
}

/**
 * GET /api/fund/campaign/list
 */
const listCampaigns = async (req, res) => {
  try {
    const { page = 1, limit = 20, category_id, status } = req.query
    const result = await fundService.listCampaigns(
      parseInt(page),
      parseInt(limit),
      category_id,
      status || 'active'
    )

    return res.status(200).json({ success: true, data: result })
  } catch (error) {
    console.error('List campaigns error:', error)
    return res
      .status(500)
      .json({ success: false, message: 'Failed to load campaigns' })
  }
}

/**
 * POST /api/fund/donate
 */
const donate = async (req, res) => {
  try {
    const {
      campaign_id,
      amount,
      donor_name,
      donor_email,
      donor_phone,
      is_anonymous,
    } = req.body

    if (!campaign_id || !amount) {
      return res.status(400).json({
        success: false,
        message: 'Campaign ID and amount are required',
      })
    }

    if (parseFloat(amount) < 1) {
      return res.status(400).json({
        success: false,
        message: 'Minimum donation amount is ₹1',
      })
    }

    const order = await fundService.createDonationOrder(campaign_id, {
      amount,
      donor_name: donor_name || (req.user ? req.user.name : 'Anonymous'),
      donor_email: donor_email || '',
      donor_phone: donor_phone || '',
      donor_id: req.user ? req.user.id : null,
      is_anonymous,
    })

    if (order?.campaign_creator_id && req.user && order.campaign_creator_id !== req.user.id) {
      await deliverNotificationToUser({
        io: req.app.get('io'),
        userId: order.campaign_creator_id,
        type: 'fund_donation_submitted',
        title: 'New donation response on your campaign',
        message: `${is_anonymous ? 'Anonymous donor' : donor_name || req.user.name} submitted ₹${amount} for ${order.campaign_title || 'your campaign'}`,
        data: {
          campaign_id: order.campaign_id || campaign_id,
          campaign_title: order.campaign_title || null,
          transaction_id: order.transaction_id || null,
          order_id: order.order_id || null,
          amount: parseFloat(amount),
          donor_id: req.user.id,
          donor_name: is_anonymous ? 'Anonymous' : donor_name || req.user.name,
          donor_phone: donor_phone || req.user.phone || null,
          donor_email: donor_email || null,
          is_anonymous: !!is_anonymous,
          submitted_at: new Date().toISOString(),
          payment_status: 'pending',
        },
      })
    }

    const io = req.app.get('io')
    if (io) {
      if (order?.campaign_creator_id) {
        io.to(`user:${order.campaign_creator_id}`).emit('fund:donation', {
          campaign_id,
          amount,
          donor_name: donor_name || 'Anonymous',
        })
      }
      io.emit('dashboard:refresh')
      io.emit('leaderboard:refresh')
    }

    return res.status(201).json({
      success: true,
      message: 'Payment order created',
      data: order,
    })
  } catch (error) {
    console.error('Donate error:', error)
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to process donation',
    })
  }
}

/**
 * POST /api/fund/webhook/cashfree
 */
const webhookCashfree = async (req, res) => {
  try {
    const signature =
      req.headers['x-cashfree-signature'] || req.headers['x-webhook-signature']
    const result = await fundService.handleWebhook(req.body, signature)

    const io = req.app.get('io')
    if (io && result?.status === 'success') {
      if (result?.campaignCreatorId) {
        await deliverNotificationToUser({
          io,
          userId: result.campaignCreatorId,
          type: 'fund_donation',
          title: 'Your campaign received a donation',
          message: `${result.isAnonymous ? 'Anonymous donor' : result.donorName || 'A donor'} donated ₹${result.donationAmount || '0'} to ${result.campaignTitle || 'your campaign'}`,
          data: {
            campaign_id: result.campaignId,
            order_id: result.orderId,
            amount: result.donationAmount,
            transaction_id: result.transactionId || null,
            donor_id: result.donorId || null,
            donor_name: result.isAnonymous ? 'Anonymous' : (result.donorName || 'A donor'),
            donor_phone: result.donorPhone || null,
            donor_email: result.donorEmail || null,
            is_anonymous: !!result.isAnonymous,
            submitted_at: result.submittedAt || null,
            payment_status: 'success',
          },
        })
      }
      io.emit('dashboard:refresh')
      io.emit('leaderboard:refresh')
    }

    return res.status(200).json({ success: true, data: result })
  } catch (error) {
    console.error('Webhook error:', error)
    return res.status(400).json({ success: false, message: error.message })
  }
}

/**
 * GET /api/fund/transactions
 */
const getTransactions = async (req, res) => {
  try {
    const { campaign_id, page = 1, limit = 20 } = req.query
    const transactions = await fundService.getTransactions(
      req.user.id,
      campaign_id,
      parseInt(page),
      parseInt(limit)
    )

    return res.status(200).json({ success: true, data: { transactions } })
  } catch (error) {
    console.error('Get transactions error:', error)
    return res
      .status(500)
      .json({ success: false, message: 'Failed to load transactions' })
  }
}

module.exports = {
  getCategories,
  createCampaign,
  listCampaigns,
  donate,
  webhookCashfree,
  getTransactions,
}
