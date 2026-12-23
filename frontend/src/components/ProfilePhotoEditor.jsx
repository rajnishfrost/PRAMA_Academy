import { useState, useRef, useCallback } from 'react'
import Cropper from 'react-easy-crop'
import { getImageUrl } from '../lib/imageUrl'
import getCroppedBlob from '../lib/cropImage'

// Avatar with a pencil button + crop/zoom popup. Shared by the student
// profile and the staff profile. `onUpload(blob)` must upload the cropped
// 400×400 JPEG and resolve when saved (throw to show an error).
export default function ProfilePhotoEditor({ photo, name, onUpload }) {
  const fileRef = useRef()
  const [uploading, setUploading] = useState(false)
  const [cropSrc, setCropSrc] = useState(null) // object URL of the picked file
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null)
  const onCropComplete = useCallback((_, areaPixels) => setCroppedAreaPixels(areaPixels), [])

  const onFileSelected = (e) => {
    const file = e.target.files?.[0]
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) { alert('Please choose an image file.'); return }
    if (file.size > 15 * 1024 * 1024) { alert('Image is too large (max 15MB).'); return }
    setCrop({ x: 0, y: 0 })
    setZoom(1)
    setCroppedAreaPixels(null)
    setCropSrc(URL.createObjectURL(file))
  }

  const closeCropper = () => {
    if (cropSrc) URL.revokeObjectURL(cropSrc)
    setCropSrc(null)
  }

  const save = async () => {
    if (!croppedAreaPixels) return
    setUploading(true)
    try {
      const blob = await getCroppedBlob(cropSrc, croppedAreaPixels, 400)
      await onUpload(blob)
      closeCropper()
    } catch (err) {
      alert(err.message || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const initial = name?.charAt(0)?.toUpperCase() || '?'

  return (
    <>
      <div className="relative w-20 h-20 shrink-0">
        {photo ? (
          <img src={getImageUrl(photo)} alt="" className="w-20 h-20 rounded-full object-cover border border-gray-200" />
        ) : (
          <div className="w-20 h-20 rounded-full bg-primary/15 text-primary flex items-center justify-center text-2xl font-bold">{initial}</div>
        )}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label="Change photo"
          title="Change photo"
          className="absolute -top-1 -right-1 w-7 h-7 rounded-full bg-primary hover:bg-primary-dark text-white flex items-center justify-center shadow-md ring-2 ring-white transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
          </svg>
        </button>
        <input ref={fileRef} type="file" accept="image/*" onChange={onFileSelected} className="hidden" />
      </div>

      {/* Photo crop modal */}
      {cropSrc && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="font-semibold text-gray-900">Adjust your photo</h3>
              <p className="text-xs text-gray-500 mt-0.5">Drag to reposition · use the slider to zoom</p>
            </div>

            <div className="relative w-full h-72 bg-gray-900">
              <Cropper
                image={cropSrc}
                crop={crop}
                zoom={zoom}
                aspect={1}
                cropShape="rect"
                showGrid={false}
                minZoom={1}
                maxZoom={3}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
              />
            </div>

            <div className="px-5 py-4 space-y-4">
              <div className="flex items-center gap-3">
                <span className="text-gray-400 text-xs font-bold">−</span>
                <input
                  type="range" min={1} max={3} step={0.01} value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="flex-1 accent-primary cursor-pointer" aria-label="Zoom"
                />
                <span className="text-gray-400 text-sm font-bold">+</span>
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={closeCropper} disabled={uploading}
                  className="flex-1 border border-gray-300 text-gray-700 font-medium py-2.5 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50">
                  Cancel
                </button>
                <button type="button" onClick={save} disabled={uploading || !croppedAreaPixels}
                  className="flex-1 bg-primary hover:bg-primary-dark text-white font-semibold py-2.5 rounded-lg transition-colors disabled:opacity-50">
                  {uploading ? 'Saving...' : 'Save Photo'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
