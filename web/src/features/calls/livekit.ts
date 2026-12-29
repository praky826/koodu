/** Sound and video. Loaded only when the server says the call uses LiveKit. */
import { Room, RoomEvent, Track } from 'livekit-client'

export type Video = { id: string; name: string; mine: boolean; track: Track }
export type Voice = { name: string; mine: boolean; muted: boolean; speaking: boolean }
export type Media = {
  sound: () => void
  mic: (on: boolean) => void
  camera: (on: boolean) => void
  close: () => void
  /** A copy of my own microphone. */
  mine: () => MediaStream | undefined
}
type Events = {
  videos: (videos: Video[]) => void
  voices: (voices: Voice[]) => void
  blocked: (is: boolean) => void
  lost: () => void
}

export function open(url: string, token: string, on: Events, want: { mic: boolean; camera: boolean }): Media {
  const room = new Room({ adaptiveStream: true, dynacast: true })
  const sounds = new Set<HTMLMediaElement>()
  let closed = false
  let connected = false
  let { mic, camera } = want

  const show = () => {
    const videos: Video[] = []
    const voices: Voice[] = []
    for (const person of [room.localParticipant, ...room.remoteParticipants.values()]) {
      const mine = person === room.localParticipant
      const name = person.name ?? ''
      voices.push({
        name,
        mine,
        muted: [...person.audioTrackPublications.values()].some((publication) => publication.isMuted),
        speaking: room.activeSpeakers.includes(person),
      })
      for (const publication of person.videoTrackPublications.values())
        if (publication.track && !publication.isMuted)
          videos.push({ id: publication.trackSid, name, mine, track: publication.track })
    }
    if (closed) return
    on.videos(videos)
    on.voices(voices)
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
    .on(RoomEvent.ParticipantConnected, show)
    .on(RoomEvent.ParticipantDisconnected, show)
    .on(RoomEvent.ActiveSpeakersChanged, show)
    .on(RoomEvent.AudioPlaybackStatusChanged, () => on.blocked(!room.canPlaybackAudio))
    .on(RoomEvent.Disconnected, () => {
      if (!closed) on.lost()
    })

  // A refused camera or microphone still leaves you in the call. After eight on video the
  // server's token allows the microphone only.
  const setMic = () => room.localParticipant.setMicrophoneEnabled(mic).catch(() => {})
  const setCamera = () => room.localParticipant.setCameraEnabled(camera).catch(() => {})

  room.connect(url, token).then(
    async () => {
      if (closed) return void room.disconnect()
      connected = true
      await setMic()
      await setCamera()
      if (closed) return void room.disconnect()
      show()
    },
    () => {
      if (!closed) on.lost()
    },
  )

  return {
    sound: () => void room.startAudio(),
    mic: (is) => {
      mic = is
      if (connected) void setMic().then(show)
    },
    camera: (is) => {
      camera = is
      if (connected) void setCamera().then(show)
    },
    mine: () => {
      const track = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack
      if (!track) return undefined
      const copy = track.clone()
      copy.enabled = true
      return new MediaStream([copy])
    },
    close: () => {
      closed = true
      sounds.forEach((element) => element.remove())
      sounds.clear()
      void room.disconnect()
    },
  }
}
