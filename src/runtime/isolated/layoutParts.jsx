// `mdeck/layout` inside an isolated frame. A layout only arranges a slide's
// parts: here it draws its own elements, and leaves a mark where a part of
// mdeck's stands. The page around the frame puts the real one there
// (IsolatedLayout.jsx), so the slide's text stays the slide's own.
import { h } from 'preact'
export { t, extractContent, prepareSlide } from '../../layouts/layoutApi.jsx'

export const MARK = 'mdeck-part'
const plain = props => JSON.stringify(props, (key, value) => typeof value === 'function' ? undefined : value)
const mark = name => ({ children, ...props }) => h(MARK, { 'data-name': name, 'data-props': plain(props) }, children)
export const MarkdownRegion = mark('MarkdownRegion')
export const HtmlContent = mark('HtmlContent')
export const Picture = mark('Picture')
export const SlideFrame = ({ children }) => children
export const themedSvg = () => null
export const inlineThemedPictures = html => html
export const ownIds = () => {}
