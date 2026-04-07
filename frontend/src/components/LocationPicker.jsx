import { useState, useEffect, useRef } from 'react'
import { MapPin, Navigation, X } from 'lucide-react'
import { Button } from './ui'
import 'leaflet/dist/leaflet.css'

export default function LocationPicker({ initialLat, initialLng, onConfirm, onCancel }) {
  const [position, setPosition] = useState([
    parseFloat(initialLat || 20.5937),
    parseFloat(initialLng || 78.9629),
  ])
  const mapContainer = useRef(null)
  const map = useRef(null)
  const L = useRef(null)
  const markerRef = useRef(null)

  // Initialize map with vanilla Leaflet
  useEffect(() => {
    // Dynamically import leaflet to avoid SSR issues
    const initMap = async () => {
      if (!mapContainer.current) return

      const leaflet = await import('leaflet')
      const Leaflet = leaflet.default

      L.current = Leaflet

      // Fix Leaflet icon issue
      delete Leaflet.Icon.Default.prototype._getIconUrl
      Leaflet.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
        iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
      })

      // Initialize map if not already done
      if (map.current === null && mapContainer.current) {
        map.current = Leaflet.map(mapContainer.current, {
          attributionControl: true,
        }).setView(position, 13)

        // Add OpenStreetMap tiles
        Leaflet.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© OpenStreetMap contributors',
        }).addTo(map.current)

        // Create custom blue icon for selected location
        const blueIcon = Leaflet.icon({
          iconUrl: `data:image/svg+xml;base64,${btoa(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#3B82F6" width="40" height="40"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11 10.07 7.5 12 7.5s3.5 1.57 3.5 3.5z"/></svg>'
          )}`,
          iconSize: [40, 40],
          iconAnchor: [20, 40],
          popupAnchor: [0, -40],
        })

        // Add initial marker
        markerRef.current = Leaflet.marker(position, { icon: blueIcon }).addTo(map.current)

        // Handle map clicks
        map.current.on('click', (e) => {
          const { lat, lng } = e.latlng
          setPosition([lat, lng])
          if (markerRef.current) {
            markerRef.current.setLatLng([lat, lng])
          }
        })
      }
    }

    initMap()

    return () => {
      // Cleanup on unmount
      if (map.current) {
        map.current.off('click')
        map.current.remove()
        map.current = null
        markerRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Get current location on load
  useEffect(() => {
    if (navigator.geolocation && (!initialLat || !initialLng)) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords
          setPosition([latitude, longitude])
          if (map.current && L.current) {
            map.current.setView([latitude, longitude], 13)
            const blueIcon = L.current.icon({
              iconUrl: `data:image/svg+xml;base64,${btoa(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#3B82F6" width="40" height="40"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11 10.07 7.5 12 7.5s3.5 1.57 3.5 3.5z"/></svg>'
              )}`,
              iconSize: [40, 40],
              iconAnchor: [20, 40],
              popupAnchor: [0, -40],
            })
            if (markerRef.current) {
              markerRef.current.setLatLng([latitude, longitude])
            } else {
              markerRef.current = L.current.marker([latitude, longitude], { icon: blueIcon }).addTo(map.current)
            }
          }
        },
        (err) => {
          console.warn('Geolocation error:', err)
        }
      )
    }
  }, [initialLat, initialLng])

  const handleCurrentLocation = () => {
    if (navigator.geolocation && map.current && L.current) {
      navigator.geolocation.getCurrentPosition((pos) => {
        const { latitude, longitude } = pos.coords
        setPosition([latitude, longitude])
        map.current.setView([latitude, longitude], 13)
        if (markerRef.current) {
          markerRef.current.setLatLng([latitude, longitude])
        }
      })
    }
  }

  const handleConfirm = () => {
    onConfirm({
      latitude: position[0].toString(),
      longitude: position[1].toString(),
    })
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-heading text-xl font-bold text-text flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            Select Location
          </h2>
          <button
            onClick={onCancel}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="h-5 w-5 text-text-secondary" />
          </button>
        </div>

        <p className="text-sm text-text-secondary mb-3">Click on the map to select a location</p>

        {/* Map Container */}
        <div
          ref={mapContainer}
          className="flex-1 rounded-xl overflow-hidden mb-4 border border-border bg-gray-200"
          style={{ minHeight: '400px', width: '100%' }}
        />

        {/* Coordinates Display */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4 text-sm">
          <p className="text-blue-900">
            <strong>Selected:</strong> {position[0].toFixed(4)}, {position[1].toFixed(4)}
          </p>
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <Button variant="outline" onClick={handleCurrentLocation} className="flex items-center gap-2">
            <Navigation className="h-4 w-4" />
            Use Current Location
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} className="flex-1">
            Confirm Location
          </Button>
        </div>
      </div>
    </div>
  )
}
