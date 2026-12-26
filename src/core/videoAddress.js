// watch?v=, youtu.be/, shorts/, embed/, live/ and v/ links all name the video the same way.
const YOUTUBE = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|(?:shorts|embed|live|v)\/)|youtu\.be\/)([\w-]+)/
const VIMEO = /vimeo\.com\/(\d+)/
const SWITCHTUBE = /tube\.switch\.ch\/(?:videos|embed)\/([\w-]+)/

/** Whether an address is a video on a site whose player can be put on a slide. */
export const isOnlineVideo = address => [YOUTUBE, VIMEO, SWITCHTUBE].some(site => site.test(address))

/** The address of the player for a video's page; any other address stays as it is. */
export function playerAddress(address, autoplay = false) {
  const [, youtube] = YOUTUBE.exec(address) ?? []
  if (youtube) return `https://www.youtube.com/embed/${youtube}?rel=0${autoplay ? '&autoplay=1&mute=1' : ''}`
  const [, vimeo] = VIMEO.exec(address) ?? []
  if (vimeo) return `https://player.vimeo.com/video/${vimeo}${autoplay ? '?autoplay=1&muted=1' : ''}`
  const [, tube] = SWITCHTUBE.exec(address) ?? []
  if (tube) return `https://tube.switch.ch/embed/${tube}${autoplay ? '?autoplay=1' : ''}`
  return address
}
