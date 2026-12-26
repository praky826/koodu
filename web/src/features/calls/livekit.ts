/** Sound and video. Loaded only when the server says the call uses LiveKit. */
import { Room, RoomEvent, Track } from 'livekit-client'

export type Video = { id: string; name: string; mine: boolean; track: Track }
export type Media = { sound: () => void; close: () => void }
type Events = { videos: (videos: Video[]) => void; blocked: (is: boolean) => void; lost: () => void }

export function open(url: string, token: string, on: Events): Media {
  const room = new Room({ adaptiveStream: true, dynacast: true })
  const sounds = new Set<HTMLMediaElement>()
  let closed = false

  const show = () => {
    const videos: Video[] = []
    for (const person of [room.localParticipant, ...room.remoteParticipants.values()])
      for (const publication of person.videoTrackPublications.values())
        if (publication.track && !publication.isMuted)
          videos.push({
            id: publication.trackSid,
            name: person.name ?? '',
            mine: person === room.localParticipant,
            track: publication.track,
          })
    if (!closed) on.videos(videos)
  }

  room
    .on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Audio) {
        const element = track.attach()
        sounds.add(element)
        document.body.append(element)
      }
      show()
    })
    .on(RoomEvent.TrackUnsubscribed, (track) => {
      for (const element of track.kind === Track.Kind.Audio ? track.detach() : []) {
        sounds.delete(element)
        element.remove()
      }
      show()
    })
    .on(RoomEvent.LocalTrackPublished, show)
    .on(RoomEvent.LocalTrackUnpublished, show)
    .on(RoomEvent.TrackMuted, show)
    .on(RoomEvent.TrackUnmuted, show)
    .on(RoomEvent.ParticipantDisconnected, show)
    .on(RoomEvent.AudioPlaybackStatusChanged, () => on.blocked(!room.canPlaybackAudio))
    .on(RoomEvent.Disconnected, () => {
      if (!closed) on.lost()
    })

  room.connect(url, token).then(
    async () => {
      if (closed) return void room.disconnect()
      // A refused camera or microphone still leaves you in the call. After eight on
      // video the server's token allows the microphone only.
      await room.localParticipant.setMicrophoneEnabled(true).catch(() => {})
      await room.localParticipant.setCameraEnabled(true).catch(() => {})
      if (closed) return void room.disconnect()
      show()
    },
    () => {
      if (!closed) on.lost()
    },
  )

  return {
    sound: () => void room.startAudio(),
    close: () => {
      closed = true
      sounds.forEach((element) => element.remove())
      sounds.clear()
      void room.disconnect()
    },
  }
}
