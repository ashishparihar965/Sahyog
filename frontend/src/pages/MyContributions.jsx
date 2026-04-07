import { useEffect, useMemo, useState } from 'react'
import { HandHeart, Heart, HandCoins, Search } from 'lucide-react'
import { Card, EmptyState, Spinner, Badge } from '../components/ui'
import { bloodAPI, fundAPI, missingAPI } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { timeAgo } from '../lib/utils'

export default function MyContributions() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [bloodResponses, setBloodResponses] = useState([])
  const [fundDonations, setFundDonations] = useState([])
  const [missingSightings, setMissingSightings] = useState([])

  useEffect(() => {
    const load = async () => {
      if (!user?.id) {
        setLoading(false)
        return
      }

      setLoading(true)
      setError('')

      try {
        const [bloodHistoryRes, fundTxRes, missingListRes] = await Promise.all([
          bloodAPI.getHistory(),
          fundAPI.getTransactions({ limit: 100 }),
          missingAPI.list({ limit: 100, status: 'missing' }),
        ])

        const responses = bloodHistoryRes?.data?.data?.responses || []
        const donations = fundTxRes?.data?.data?.transactions || []

        const missingPersons = missingListRes?.data?.data?.missing_persons || []
        const detailResults = await Promise.all(
          missingPersons.map((item) => missingAPI.getDetail(item.id).catch(() => null))
        )

        const sightings = detailResults
          .map((res) => res?.data?.data)
          .filter(Boolean)
          .flatMap((detail) =>
            (detail.sightings || [])
              .filter((sighting) => sighting.reporter_id === user.id)
              .map((sighting) => ({
                ...sighting,
                missing_person_name: detail.name,
              }))
          )

        setBloodResponses(responses)
        setFundDonations(donations)
        setMissingSightings(sightings)
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load your contributions')
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [user?.id])

  const totalCount = useMemo(
    () => bloodResponses.length + fundDonations.length + missingSightings.length,
    [bloodResponses.length, fundDonations.length, missingSightings.length]
  )

  if (loading) return <Spinner size="lg" />

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-text flex items-center gap-2">
          <HandHeart className="h-7 w-7 text-primary" />
          My Contributions
        </h1>
        <p className="text-text-secondary mt-1">
          Your responses, donations, and sightings
        </p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card className="!p-4" hover={false}>
          <p className="text-xs text-text-secondary">Blood Responses</p>
          <p className="text-2xl font-bold text-text mt-1">{bloodResponses.length}</p>
        </Card>
        <Card className="!p-4" hover={false}>
          <p className="text-xs text-text-secondary">Fund Donations</p>
          <p className="text-2xl font-bold text-text mt-1">{fundDonations.length}</p>
        </Card>
        <Card className="!p-4" hover={false}>
          <p className="text-xs text-text-secondary">Missing Sightings</p>
          <p className="text-2xl font-bold text-text mt-1">{missingSightings.length}</p>
        </Card>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {totalCount === 0 ? (
        <EmptyState
          icon={HandHeart}
          title="No contributions yet"
          description="You haven't made contributions yet. Start helping the community."
        />
      ) : (
        <div className="space-y-4">
          {bloodResponses.map((item) => (
            <Card key={`blood-res-${item.id}`} className="!p-4" hover={false}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-text flex items-center gap-2">
                    <Heart className="h-4 w-4 text-primary" />
                    Responded to blood request: {item.patient_name}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    {item.blood_group} • {item.hospital_name || 'Hospital N/A'} • {timeAgo(item.created_at)}
                  </p>
                </div>
                <Badge variant="success">Contributed</Badge>
              </div>
            </Card>
          ))}

          {fundDonations.map((item) => (
            <Card key={`fund-donation-${item.id}`} className="!p-4" hover={false}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-text flex items-center gap-2">
                    <HandCoins className="h-4 w-4 text-amber-500" />
                    Donated to: {item.campaign_title}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    ₹{item.amount} • {timeAgo(item.created_at)}
                  </p>
                </div>
                <Badge variant={item.payment_status === 'success' ? 'success' : 'warning'}>
                  {item.payment_status}
                </Badge>
              </div>
            </Card>
          ))}

          {missingSightings.map((item) => (
            <Card key={`missing-sighting-${item.id}`} className="!p-4" hover={false}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-text flex items-center gap-2">
                    <Search className="h-4 w-4 text-secondary" />
                    Sighting for: {item.missing_person_name || 'Unknown'}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    {item.address || 'Address N/A'} • {timeAgo(item.created_at)}
                  </p>
                </div>
                <Badge variant="success">Reported</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
