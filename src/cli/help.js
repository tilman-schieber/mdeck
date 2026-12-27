import { c } from './ui.js'

// ── Help ──────────────────────────────────────────────────────────────────────
// `mdeck --help` lists the commands, one line each; `mdeck <command> --help`
// adds that command's options.
const cmd = (name, args, text) => `    ${c.green}mdeck ${name}${c.reset}${args ? ` ${args}` : ''}`.padEnd(48 + c.green.length + c.reset.length) + text

export const HELP = `
  ${c.bold}mdeck${c.reset} — markdown slide deck

  ${c.dim}Make and present${c.reset}
${cmd('', '', 'Start page: make, open or import a talk, or copy an example')}
${cmd('new', '', 'Make a presentation with guided questions')}
${cmd('import', '<talk.pptx>', 'Make a talk from a PowerPoint or .mdeck file')}
${cmd('run', '[slides.md]', 'Launch page: present, edit, check and send')}
${cmd('rehearse', '[slides.md]', 'Present and save how long each slide takes')}
${cmd('edit', '[slides.md]', 'Edit slides in the browser')}
${cmd('design', '[folder]', 'Try and fine-tune themes and palettes')}
${cmd('themes', '<action>', 'Find, install, update or remove themes')}
${cmd('palettes', '<action>', 'The same for palettes')}

  ${c.dim}Hand out${c.reset}
${cmd('build', '[slides.md]', 'A folder to host')}
${cmd('send', '[slides.md]', 'One HTML file to send, without notes, with a PDF inside')}
${cmd('publish', '[slides.md]', 'Put the deck on your server, to open with a link')}
${cmd('pdf', '[slides.md]', 'A PDF, one page per slide')}
${cmd('pack', '[slides.md]', 'One .mdeck file to pass on for editing')}
${cmd('preview', '[folder]', 'Preview a built folder')}

  ${c.dim}Check and look up${c.reset}
${cmd('check', '[slides.md]', 'Find mistakes in the deck')}
${cmd('snapshot', '[slides.md]', 'Pictures of slides as PNG files')}
${cmd('results', '[slides.md]', 'The answers kept in the talk, as CSV or JSON')}
${cmd('list', '[kind]', 'Layouts, themes, palettes and dataviews')}
${cmd('starter', '<layout>', 'Starter Markdown for a layout')}
${cmd('docs', '[guide]', 'Open the guides')}
${cmd('skill', '', 'The slide-writing skill for AI assistants')}
${cmd('server', '', 'The server for polls and for presenting from an iPad')}

  ${c.bold}slides.md${c.reset} defaults to the deck in this folder.
  ${c.green}mdeck <command> --help${c.reset} shows a command's options; ${c.green}mdeck --version${c.reset} which mdeck this is.
  A ${c.bold}.mdeck${c.reset} file works in place of slides.md: changes are saved into it.
`

// Options shared by build, send and pdf.
const OUTPUT_OPTIONS = `
      --slide 3,5-7          only these slides, numbered as in the deck
      --no-drawings          leave out <slides>.drawings.json
      --no-results           leave out <slides>.results.json, the answers kept in the talk`

export const COMMAND_HELP = {
  import: `
    ${c.green}mdeck import${c.reset} <talk.pptx | talk.mdeck>
      Makes a folder with the slides file and its pictures from a PowerPoint file: headings, text,
      lists, tables, charts, pictures and speaker notes, without the design. Says what stayed behind.
      From a .mdeck file (mdeck pack, or Download in the browser editor), or a zip with a deck: the
      folder with everything in it.`,
  run: `
    ${c.green}mdeck run${c.reset} [slides.md]
      --network              reach the slides from phones and tablets on this network
      --server [address]     present through your server, from an iPad on any network: the address,
                             the deck's server setting or MDECK_SERVER, with the key in MDECK_SERVER_KEY.
                             With both variables set, the server is used whenever it answers.
      --no-server            present from this computer only
      --no-open              do not open the browser
      --port <number>`,
  rehearse: `
    ${c.green}mdeck rehearse${c.reset} [slides.md]
      Like run, opening the presenter view rehearsing: each slide is timed, and the times can be
      saved into the deck (time: 1m30s). Takes run's options.`,
  edit: `
    ${c.green}mdeck edit${c.reset} [slides.md]
      Type on the slides and arrange them; saves into the file, also into a .mdeck file.
      --no-open   --port <number>`,
  design: `
    ${c.green}mdeck design${c.reset} [folder | slides.md]
      Themes and palettes on a sample deck; saves into the folder's extensions/ (default: this folder).`,
  themes: `
    ${c.green}mdeck themes${c.reset} search [words] | install <theme> | remove <theme> | update [theme] | list
      install brings the theme's default palette along, for every deck;
      add slides.md or --local to install it for one deck only.
      --force                replace files you edited`,
  palettes: `
    ${c.green}mdeck palettes${c.reset} search [words] | install <palette> | remove <palette> | update [palette] | list
      Like themes.`,
  build: `
    ${c.green}mdeck build${c.reset} [slides.md] [-o dir/]
      --reader               the reader view: notes removed unless --notes, polls kept as a record
                             unless --no-polls
      --single-file          everything in one HTML file
      --launchers            add macOS/Linux and Windows launchers (folders only)${OUTPUT_OPTIONS}`,
  send: `
    ${c.green}mdeck send${c.reset} [slides.md] [-o talk.html]
      --notes                keep the speaker notes
      --no-polls             leave out the slides with polls and join codes
      --no-pdf               no PDF inside${OUTPUT_OPTIONS}`,
  pdf: `
    ${c.green}mdeck pdf${c.reset} [slides.md] [-o talk.pdf]
      --no-polls             leave out the slides with polls and join codes${OUTPUT_OPTIONS}`,
  pack: `
    ${c.green}mdeck pack${c.reset} [slides.md] [-o talk.mdeck]
      The deck with its pictures, layouts, theme, code, drawings and kept answers in one file, which
      mdeck import and the browser editor open again. Speaker notes and hidden slides are in it.`,
  preview: `
    ${c.green}mdeck preview${c.reset} [folder]
      Serves a built folder (default: dist).
      --no-open   --port <number>`,
  check: `
    ${c.green}mdeck check${c.reset} [slides.md]
      --strict               warnings count as errors
      --render               also show every slide in Chrome, all steps revealed: content that does
                             not fit, text cut off or hard to read, errors on the page`,
  snapshot: `
    ${c.green}mdeck snapshot${c.reset} [slides.md] [-o folder]
      Pictures go to .mdeck-snapshots/ unless -o names a folder.
      --slide <numbers>      only these slides: 3, 3,5 or 2-4
      --sheet                one picture of them all in a grid, each under its number and heading
      --dark | --light       in this appearance instead of the deck's own
      --no-drawings          without the drawings; --no-results without the answers kept in the talk`,
  results: `
    ${c.green}mdeck results${c.reset} [slides.md] [-o answers.csv]
      Every answer as CSV: slide, room, kind, question, phone, time, answer.
      --summary              one row per option, number or word, with how many chose it
      --json                 each question with its summary and answers`,
  list: `
    ${c.green}mdeck list${c.reset} [layouts | themes | palettes | dataviews] [slides.md]
      Built-in, installed and deck-local extensions.
      --json`,
  starter: `
    ${c.green}mdeck starter${c.reset} <layout> [slides.md]
      Prints starter Markdown for the layout.`,
  docs: `
    ${c.green}mdeck docs${c.reset} [guide]
      --no-open   --port <number>
      --build [-o folder]    build the guides as a static site`,
  skill: `
    ${c.green}mdeck skill${c.reset} [--install <assistant>...] [--project] [--print]
      Assistants: claude, codex, cursor, copilot, gemini. --project installs into this folder,
      --print writes the skill to the terminal.`,
  publish: `
    ${c.green}mdeck publish${c.reset} [slides.md] [--server https://…] [--name talk]
      Uploads the deck as one reader file, without speaker notes, to a server started with
      mdeck server --decks, and prints its link. The key is in MDECK_SERVER_KEY; the address
      is --server, the deck's server setting or MDECK_SERVER. A name that is taken is refused.
      A deck in several languages (talk.en.md beside talk.de.md) is published as one, as talk:
      readers get the language of their browser and can switch.
      --replace              overwrite the deck already published under this name
      --notes                keep the speaker notes (anyone with the link can read them)
      --no-polls             leave out slides with polls
      --remove               take the deck down (with --name, no slides file is needed)
      --slide 3,5-7          only these slides, numbered as in the deck
      --no-drawings          leave out the drawings made on the slides
      --no-results           leave out the saved poll results`,
  server: `
    ${c.green}mdeck server${c.reset} [--port 8787] [--host [address]] [--decks <folder>] [--editor <folder>]
      --decks <folder>       keep decks published with mdeck publish there and show them at /d/<name>
                             (needs MDECK_SERVER_KEY)
      --editor <folder>      hand out the built browser editor at /edit/; decks stay in
                             each browser; for polls, type MDECK_SERVER_KEY in there (browser/README.md)
      --check [address]      test a running server from here instead of starting one: reachable,
                             version, CORS, live updates and WebSocket upgrades through your web
                             server; with its key in MDECK_SERVER_KEY, also presenting through it
      Open / on the server for its status page; /health answers monitors.
      Put a web server with HTTPS in front.`,
}
