const { query } = require('../config/db')

const TRUST_ACTIONS = {
  BLOOD_DONOR_REGISTERED: {
    delta: 2,
    label: 'blood donor registration',
  },
  BLOOD_REQUEST_RESPONDED: {
    delta: 5,
    label: 'blood response',
  },
  FUND_DONATION_SUCCESS: {
    label: 'fund donation',
    delta: ({ amount } = {}) => {
      const donationAmount = Math.max(parseFloat(amount) || 0, 0)
      const amountBonus = Math.min(Math.floor(donationAmount / 1000), 8)
      return 2 + amountBonus
    },
  },
  MISSING_REPORT_CREATED: {
    delta: 3,
    label: 'missing person report',
  },
  MISSING_SIGHTING_REPORTED: {
    delta: 4,
    label: 'missing person sighting',
  },
  ADMIN_VERIFICATION_APPROVED: {
    delta: 20,
    label: 'verified profile',
  },
  ADMIN_REPORT_RESOLVED: {
    delta: -10,
    label: 'admin report action',
  },
}

const normalizeDelta = (delta) => {
  const parsed = Number(delta)
  if (!Number.isFinite(parsed) || parsed === 0) {
    return 0
  }
  return Math.trunc(parsed)
}

const adjustTrustScore = async (
  userId,
  delta,
  reason = 'activity',
  meta = {},
  db = null
) => {
  const change = normalizeDelta(delta)
  if (!change) {
    return null
  }

  const executor = db ? db.query.bind(db) : query

  const result = await executor(
    `UPDATE users
     SET trust_score = GREATEST(0, LEAST(trust_score + $2, 100)), updated_at = NOW()
     WHERE id = $1
     RETURNING id, trust_score`,
    [userId, change]
  )

  if (result.rows.length === 0) {
    throw new Error('User not found')
  }

  return {
    user_id: result.rows[0].id,
    trust_score: parseInt(result.rows[0].trust_score, 10),
    delta: change,
    reason,
    meta,
  }
}

const rewardTrustActivity = async (userId, action, meta = {}, db = null) => {
  const rule = TRUST_ACTIONS[action]
  if (!rule) {
    throw new Error(`Unknown trust action: ${action}`)
  }

  const delta = typeof rule.delta === 'function' ? rule.delta(meta) : rule.delta
  return adjustTrustScore(userId, delta, rule.label || action, meta, db)
}

module.exports = {
  TRUST_ACTIONS,
  adjustTrustScore,
  rewardTrustActivity,
}