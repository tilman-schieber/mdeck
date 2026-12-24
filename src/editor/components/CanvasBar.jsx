import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'
import { InsertMenu } from './InsertMenu.jsx'
import { PictureButton } from './Pictures.jsx'

const TEXTS = [['heading', 'heading', 'Heading'], ['text', 'text', 'Text'], ['list', 'list', 'List']]

// What can be put on the slide, above it. It goes below the selected part.
export function CanvasBar({ command, onPictures, takenRooms }) {
  return <div class="canvas-bar" role="toolbar" aria-label="Add to the slide">
    {TEXTS.map(([insert, icon, title]) => <button type="button" key={insert} class="btn is-small" title={`Add: ${title.toLowerCase()}`} onClick={() => command({ insert })}><Icon name={icon} size={15} />{title}</button>)}
    <PictureButton multiple class="is-small" onFiles={onPictures}><Icon name="picture" size={15} />Picture</PictureButton>
    <InsertMenu more takenRooms={takenRooms} onInsert={markdown => command({ markdown })} />
  </div>
}
