import React, { useState, useEffect } from 'react'
import { Track, Clip } from '../types'

interface AudioLengthMismatch {
  audioTrackId: string
  audioClipId: string
  audioClip: Clip
  audioDuration: number
  videoDuration: number
  mismatchType: 'audio_longer' | 'audio_shorter'
  suggestedActions: string[]
}

interface AudioLengthMismatchHandlerProps {
  tracks: Track[]
  onClipUpdate: (clipId: string, updates: Partial<Clip>) => void
  className?: string
}

const AudioLengthMismatchHandler: React.FC<AudioLengthMismatchHandlerProps> = ({
  tracks,
  onClipUpdate,
  className = ''
}) => {
  const [mismatches, setMismatches] = useState<AudioLengthMismatch[]>([])
  const [showMismatchPanel, setShowMismatchPanel] = useState(false)

  // Calculate total video duration
  const getVideoDuration = (): number => {
    let maxDuration = 0
    tracks.forEach(track => {
      if (track.type === 'video') {
        track.clips.forEach(clip => {
          const clipEnd = clip.startTime + clip.duration
          if (clipEnd > maxDuration) {
            maxDuration = clipEnd
          }
        })
      }
    })
    return maxDuration
  }

  // Calculate total audio duration for a track
  const getAudioTrackDuration = (track: Track): number => {
    let maxDuration = 0
    track.clips.forEach(clip => {
      const clipEnd = clip.startTime + clip.duration
      if (clipEnd > maxDuration) {
        maxDuration = clipEnd
      }
    })
    return maxDuration
  }

  // Detect audio-video length mismatches
  const detectMismatches = (): AudioLengthMismatch[] => {
    const videoDuration = getVideoDuration()
    const detectedMismatches: AudioLengthMismatch[] = []

    if (videoDuration === 0) return detectedMismatches

    tracks.forEach(track => {
      if (track.type === 'audio') {
        const audioDuration = getAudioTrackDuration(track)
        
        if (Math.abs(audioDuration - videoDuration) > 1) { // 1 second tolerance
          track.clips.forEach(clip => {
            const clipEnd = clip.startTime + clip.duration
            
            if (clipEnd > videoDuration + 1) {
              // Audio extends beyond video
              detectedMismatches.push({
                audioTrackId: track.id,
                audioClipId: clip.id,
                audioClip: clip,
                audioDuration: clipEnd,
                videoDuration,
                mismatchType: 'audio_longer',
                suggestedActions: [
                  'Trim audio to match video length',
                  'Extend video to match audio length',
                  'Fade out audio at video end'
                ]
              })
            } else if (videoDuration > audioDuration + 1) {
              // Video extends beyond audio
              detectedMismatches.push({
                audioTrackId: track.id,
                audioClipId: clip.id,
                audioClip: clip,
                audioDuration,
                videoDuration,
                mismatchType: 'audio_shorter',
                suggestedActions: [
                  'Loop audio to match video length',
                  'Add silence to fill gap',
                  'Trim video to match audio length'
                ]
              })
            }
          })
        }
      }
    })

    return detectedMismatches
  }

  // Update mismatches when tracks change
  useEffect(() => {
    const newMismatches = detectMismatches()
    setMismatches(newMismatches)
    setShowMismatchPanel(newMismatches.length > 0)
  }, [tracks])

  // Handle mismatch resolution actions
  const handleTrimAudioToVideo = (mismatch: AudioLengthMismatch) => {
    const newDuration = Math.max(0.1, mismatch.videoDuration - mismatch.audioClip.startTime)
    onClipUpdate(mismatch.audioClipId, {
      duration: newDuration,
      trimEnd: mismatch.audioClip.trimEnd + (mismatch.audioClip.duration - newDuration)
    })
  }

  const handleAddFadeOut = (mismatch: AudioLengthMismatch) => {
    const fadeOutEffect = {
      id: `fade-out-${Date.now()}`,
      type: 'fade-out' as const,
      parameters: { duration: 2 }, // 2 second fade
      startTime: Math.max(0, mismatch.videoDuration - 2),
      duration: 2
    }

    const updatedEffects = [...mismatch.audioClip.effects, fadeOutEffect]
    onClipUpdate(mismatch.audioClipId, { effects: updatedEffects })
  }

  const handleLoopAudio = (mismatch: AudioLengthMismatch) => {
    // For now, we'll duplicate the clip to simulate looping
    // In a real implementation, this would be handled by the audio processing engine
    const originalDuration = mismatch.audioClip.duration
    const neededDuration = mismatch.videoDuration - mismatch.audioClip.startTime
    const loopCount = Math.ceil(neededDuration / originalDuration)
    
    // Update the clip duration to cover the needed time
    onClipUpdate(mismatch.audioClipId, {
      duration: neededDuration,
      effects: [
        ...mismatch.audioClip.effects,
        {
          id: `loop-${Date.now()}`,
          type: 'volume-adjust' as const,
          parameters: { loop: loopCount },
          startTime: 0,
          duration: neededDuration
        }
      ]
    })
  }

  const handleAddSilence = (mismatch: AudioLengthMismatch) => {
    // Extend the clip with silence (represented by reducing volume at the end)
    const silenceDuration = mismatch.videoDuration - mismatch.audioDuration
    onClipUpdate(mismatch.audioClipId, {
      duration: mismatch.audioClip.duration + silenceDuration
    })
  }

  const handleDismissMismatch = (mismatchIndex: number) => {
    setMismatches(prev => prev.filter((_, index) => index !== mismatchIndex))
  }

  const formatTime = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${minutes}:${secs.toString().padStart(2, '0')}`
  }

  if (mismatches.length === 0) {
    return null
  }

  return (
    <div className={`bg-yellow-50 border border-yellow-200 rounded-lg ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-yellow-200">
        <div className="flex items-center space-x-2">
          <svg className="w-5 h-5 text-yellow-600" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
          <h3 className="text-sm font-medium text-yellow-800">
            Audio-Video Length Mismatches Detected ({mismatches.length})
          </h3>
        </div>
        <button
          onClick={() => setShowMismatchPanel(!showMismatchPanel)}
          className="text-yellow-600 hover:text-yellow-800 transition-colors"
        >
          {showMismatchPanel ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          )}
        </button>
      </div>

      {/* Mismatch Details */}
      {showMismatchPanel && (
        <div className="p-4 space-y-4">
          {mismatches.map((mismatch, index) => (
            <div key={`${mismatch.audioTrackId}-${mismatch.audioClipId}-${index}`} className="bg-white rounded-lg border border-yellow-200 p-4">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h4 className="text-sm font-medium text-gray-900">
                    {mismatch.mismatchType === 'audio_longer' ? '🎵 Audio Longer Than Video' : '🎵 Audio Shorter Than Video'}
                  </h4>
                  <p className="text-sm text-gray-600 mt-1">
                    Audio: {formatTime(mismatch.audioDuration)} | Video: {formatTime(mismatch.videoDuration)}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    Clip: {mismatch.audioClip.sourceUrl.split('/').pop() || 'Unknown'}
                  </p>
                </div>
                <button
                  onClick={() => handleDismissMismatch(index)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                  title="Dismiss this mismatch"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2">
                {mismatch.mismatchType === 'audio_longer' ? (
                  <>
                    <button
                      onClick={() => handleTrimAudioToVideo(mismatch)}
                      className="inline-flex items-center px-3 py-1.5 border border-yellow-300 text-xs font-medium rounded text-yellow-700 bg-yellow-50 hover:bg-yellow-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500"
                    >
                      ✂️ Trim Audio
                    </button>
                    <button
                      onClick={() => handleAddFadeOut(mismatch)}
                      className="inline-flex items-center px-3 py-1.5 border border-yellow-300 text-xs font-medium rounded text-yellow-700 bg-yellow-50 hover:bg-yellow-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500"
                    >
                      🎚️ Add Fade Out
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => handleLoopAudio(mismatch)}
                      className="inline-flex items-center px-3 py-1.5 border border-yellow-300 text-xs font-medium rounded text-yellow-700 bg-yellow-50 hover:bg-yellow-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500"
                    >
                      🔄 Loop Audio
                    </button>
                    <button
                      onClick={() => handleAddSilence(mismatch)}
                      className="inline-flex items-center px-3 py-1.5 border border-yellow-300 text-xs font-medium rounded text-yellow-700 bg-yellow-50 hover:bg-yellow-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500"
                    >
                      🔇 Add Silence
                    </button>
                  </>
                )}
              </div>

              {/* Visual Indicator */}
              <div className="mt-3">
                <div className="flex items-center space-x-2 text-xs text-gray-500">
                  <span>Timeline:</span>
                  <div className="flex-1 h-2 bg-gray-200 rounded relative">
                    {/* Video duration bar */}
                    <div 
                      className="absolute top-0 left-0 h-full bg-blue-400 rounded"
                      style={{ width: `${Math.min(100, (mismatch.videoDuration / Math.max(mismatch.audioDuration, mismatch.videoDuration)) * 100)}%` }}
                      title={`Video: ${formatTime(mismatch.videoDuration)}`}
                    />
                    {/* Audio duration bar */}
                    <div 
                      className="absolute top-0 left-0 h-full bg-green-400 rounded opacity-70"
                      style={{ width: `${Math.min(100, (mismatch.audioDuration / Math.max(mismatch.audioDuration, mismatch.videoDuration)) * 100)}%` }}
                      title={`Audio: ${formatTime(mismatch.audioDuration)}`}
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="flex items-center space-x-1">
                      <div className="w-2 h-2 bg-blue-400 rounded"></div>
                      <span>Video</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <div className="w-2 h-2 bg-green-400 rounded"></div>
                      <span>Audio</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default AudioLengthMismatchHandler