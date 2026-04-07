import { useEffect, useMemo, useState } from 'react'
import { FileText, Heart, HandCoins, Search } from 'lucide-react'
import { Card, EmptyState, Spinner, Badge } from '../components/ui'
import { bloodAPI, fundAPI, missingAPI, reportAPI } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { timeAgo } from '../lib/utils'

export default function MyRequests() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [bloodRequests, setBloodRequests] = useState([])
  const [fundCampaigns, setFundCampaigns] = useState([])
  const [missingReports, setMissingReports] = useState([])
  const [myReports, setMyReports] = useState([])
  const [expandedItems, setExpandedItems] = useState({})
  const [loadingResponses, setLoadingResponses] = useState({})
  const [fundResponses, setFundResponses] = useState({})
  const [missingResponses, setMissingResponses] = useState({})

  useEffect(() => {
    const load = async () => {
      if (!user?.id) {
        setLoading(false)
        return
      }

      setLoading(true)
      setError('')

      try {
        const [bloodHistoryRes, fundCampaignRes, missingListRes, reportListRes] =
          await Promise.all([
            bloodAPI.getHistory(),
            fundAPI.listCampaigns({ limit: 100 }),
            missingAPI.list({ limit: 100, status: 'missing' }),
            reportAPI.list({ limit: 100 }),
          ])

        const requests = bloodHistoryRes?.data?.data?.requests || []
        const campaigns = (fundCampaignRes?.data?.data?.campaigns || []).filter(
          (campaign) => campaign.creator_id === user.id
        )
        const missing = (missingListRes?.data?.data?.missing_persons || []).filter(
          (item) => item.reporter_id === user.id
        )
        const reports = reportListRes?.data?.data?.reports || []

        setBloodRequests(requests)
        setFundCampaigns(campaigns)
        setMissingReports(missing)
        setMyReports(reports)
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load your requests')
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [user?.id])

  const totalCount = useMemo(
    () =>
      bloodRequests.length +
      fundCampaigns.length +
      missingReports.length +
      myReports.length,
    [bloodRequests.length, fundCampaigns.length, missingReports.length, myReports.length]
  )

  const toggleExpanded = (key) => {
    setExpandedItems((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const loadFundResponses = async (campaignId) => {
    if (fundResponses[campaignId]) return
    setLoadingResponses((prev) => ({ ...prev, [`fund-${campaignId}`]: true }))
    try {
      const { data } = await fundAPI.getTransactions({ campaign_id: campaignId, limit: 100 })
      setFundResponses((prev) => ({ ...prev, [campaignId]: data?.data?.transactions || [] }))
    } finally {
      setLoadingResponses((prev) => ({ ...prev, [`fund-${campaignId}`]: false }))
    }
  }

  const loadMissingResponses = async (missingId) => {
    if (missingResponses[missingId]) return
    setLoadingResponses((prev) => ({ ...prev, [`missing-${missingId}`]: true }))
    try {
      const { data } = await missingAPI.getDetail(missingId)
      setMissingResponses((prev) => ({ ...prev, [missingId]: data?.data?.sightings || [] }))
    } finally {
      setLoadingResponses((prev) => ({ ...prev, [`missing-${missingId}`]: false }))
    }
  }

  if (loading) return <Spinner size="lg" />

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-text flex items-center gap-2">
          <FileText className="h-7 w-7 text-primary" />
          My Requests
        </h1>
        <p className="text-text-secondary mt-1">
          Your submitted requests and reports across modules
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="!p-4" hover={false}>
          <p className="text-xs text-text-secondary">Blood Requests</p>
          <p className="text-2xl font-bold text-text mt-1">{bloodRequests.length}</p>
        </Card>
        <Card className="!p-4" hover={false}>
          <p className="text-xs text-text-secondary">Fund Campaigns</p>
          <p className="text-2xl font-bold text-text mt-1">{fundCampaigns.length}</p>
        </Card>
        <Card className="!p-4" hover={false}>
          <p className="text-xs text-text-secondary">Missing Reports</p>
          <p className="text-2xl font-bold text-text mt-1">{missingReports.length}</p>
        </Card>
        <Card className="!p-4" hover={false}>
          <p className="text-xs text-text-secondary">General Reports</p>
          <p className="text-2xl font-bold text-text mt-1">{myReports.length}</p>
        </Card>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {totalCount === 0 ? (
        <EmptyState
          icon={FileText}
          title="No requests yet"
          description="You haven't submitted any requests or reports yet."
        />
      ) : (
        <div className="space-y-4">
          {bloodRequests.map((item) => (
            <Card key={`blood-${item.id}`} className="!p-4" hover={false}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-text flex items-center gap-2">
                    <Heart className="h-4 w-4 text-primary" />
                    Blood request for {item.patient_name}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    {item.blood_group} • {item.city || 'N/A'} • {timeAgo(item.created_at)}
                  </p>
                  <button
                    type="button"
                    onClick={() => toggleExpanded(`blood-${item.id}`)}
                    className="mt-2 text-xs font-medium text-primary hover:underline"
                  >
                    {expandedItems[`blood-${item.id}`] ? 'Hide Responses' : `Show Responses (${item.response_count || 0})`}
                  </button>
                </div>
                <Badge variant={item.status || 'normal'}>{item.status || 'active'}</Badge>
              </div>
              {expandedItems[`blood-${item.id}`] && (
                <div className="mt-3 border-t border-border pt-3 space-y-2">
                  {(item.responses || []).length === 0 ? (
                    <p className="text-xs text-text-muted">No responses yet.</p>
                  ) : (
                    item.responses.map((response) => (
                      <div key={response.id} className="p-2 rounded-lg bg-surface-hover">
                        <p className="text-sm font-medium text-text">{response.donor_name || 'Donor'}</p>
                        <p className="text-xs text-text-secondary">
                          {response.donor_phone || 'No phone'} • {response.donor_city || 'City N/A'} • {timeAgo(response.created_at)}
                        </p>
                        {response.message && (
                          <p className="text-xs text-text mt-1">Message: {response.message}</p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </Card>
          ))}

          {fundCampaigns.map((item) => (
            <Card key={`fund-${item.id}`} className="!p-4" hover={false}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-text flex items-center gap-2">
                    <HandCoins className="h-4 w-4 text-amber-500" />
                    Fund campaign: {item.title}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    ₹{item.raised_amount || 0} raised of ₹{item.target_amount || 0} • {timeAgo(item.created_at)}
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      const key = `fund-${item.id}`
                      const nextOpen = !expandedItems[key]
                      toggleExpanded(key)
                      if (nextOpen) {
                        await loadFundResponses(item.id)
                      }
                    }}
                    className="mt-2 text-xs font-medium text-primary hover:underline"
                  >
                    {expandedItems[`fund-${item.id}`]
                      ? 'Hide Responses'
                      : `Show Responses (${item.donor_count || 0})`}
                  </button>
                </div>
                <Badge variant={item.status || 'normal'}>{item.status || 'active'}</Badge>
              </div>
              {expandedItems[`fund-${item.id}`] && (
                <div className="mt-3 border-t border-border pt-3 space-y-2">
                  {loadingResponses[`fund-${item.id}`] ? (
                    <p className="text-xs text-text-muted">Loading responses...</p>
                  ) : (fundResponses[item.id] || []).length === 0 ? (
                    <p className="text-xs text-text-muted">No responses yet.</p>
                  ) : (
                    (fundResponses[item.id] || []).map((response) => (
                      <div key={response.id} className="p-2 rounded-lg bg-surface-hover">
                        <p className="text-sm font-medium text-text">
                          {response.is_anonymous ? 'Anonymous donor' : response.donor_name || 'Donor'}
                        </p>
                        <p className="text-xs text-text-secondary">
                          ₹{response.amount} • {response.payment_status} • {timeAgo(response.created_at)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </Card>
          ))}

          {missingReports.map((item) => (
            <Card key={`missing-${item.id}`} className="!p-4" hover={false}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-text flex items-center gap-2">
                    <Search className="h-4 w-4 text-secondary" />
                    Missing report: {item.name}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    {item.city || 'N/A'} • Sightings: {item.sighting_count || 0} • {timeAgo(item.created_at)}
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      const key = `missing-${item.id}`
                      const nextOpen = !expandedItems[key]
                      toggleExpanded(key)
                      if (nextOpen) {
                        await loadMissingResponses(item.id)
                      }
                    }}
                    className="mt-2 text-xs font-medium text-primary hover:underline"
                  >
                    {expandedItems[`missing-${item.id}`]
                      ? 'Hide Responses'
                      : `Show Responses (${item.sighting_count || 0})`}
                  </button>
                </div>
                <Badge variant={item.status || 'normal'}>{item.status || 'missing'}</Badge>
              </div>
              {expandedItems[`missing-${item.id}`] && (
                <div className="mt-3 border-t border-border pt-3 space-y-2">
                  {loadingResponses[`missing-${item.id}`] ? (
                    <p className="text-xs text-text-muted">Loading responses...</p>
                  ) : (missingResponses[item.id] || []).length === 0 ? (
                    <p className="text-xs text-text-muted">No responses yet.</p>
                  ) : (
                    (missingResponses[item.id] || []).map((response) => (
                      <div key={response.id} className="p-2 rounded-lg bg-surface-hover">
                        <p className="text-sm font-medium text-text">{response.reporter_name || 'Reporter'}</p>
                        <p className="text-xs text-text-secondary">
                          {response.address || 'Address N/A'} • {timeAgo(response.created_at)}
                        </p>
                        {response.description && (
                          <p className="text-xs text-text mt-1">{response.description}</p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </Card>
          ))}

          {myReports.map((item) => (
            <Card key={`report-${item.id}`} className="!p-4" hover={false}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-text">General report: {item.report_type}</p>
                  <p className="text-xs text-text-secondary mt-1">
                    Reason: {item.reason} • {timeAgo(item.created_at)}
                  </p>
                </div>
                <Badge variant={item.status || 'normal'}>{item.status || 'pending'}</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
