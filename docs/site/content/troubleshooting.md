# When something goes wrong

Most problems come from a filename, a small settings mistake, or a preview that is no longer running. Start with the message you see below.

If an AI assistant wrote or changed the slides, ask it first. It can run `mdeck check`, read the message and fix the file:

```prompt
The picture on the title slide is missing. Run mdeck check and fix
what it reports.
```

## The editor on the web

- **A talk is gone.** It is only in the browser, and on the computer, where you made it. Look under **New, open, your talks…** there. If the site's data was deleted, open the `.mdeck` file you downloaded.
- **A talk is not saved into its folder.** The line above the slides says why. Usually your browser wants to be asked again: press **Allow saving**. Until then your changes are kept in the browser.
- **It does not open without a connection.** It has to have been open once, with a connection, in the same browser. Private windows forget it.
- **A new version is there, but you see the old one.** Reload it. If the editor is open in more than one window, close the others first.
- **The font looks different without a connection.** Open the talk once with a connection, so that the browser keeps the theme's fonts.

The rest of this page is about the command line.

## The command is not recognized

If the terminal cannot find `mdeck`, install it with `npm install -g mdeck` (see [Install mdeck](install.html)). Close and reopen the terminal, then try `mdeck --help`.

If it cannot find `npm` or `node`, Node.js needs to be installed or made available in your terminal first. Ask the person who manages your computer if you do not normally install software yourself.

## The slide file cannot be found

Check that the terminal is open in the folder containing your talk. Look at the filename carefully: a plain-text editor may have saved `my-talk.md.txt` instead of `my-talk.md`.

For a file in another folder, give its path:

```sh
mdeck run "talks/my garden talk.md"
```

## The preview does not update

Save the slide file, and check that the terminal running `mdeck run` is still open. Make sure you are viewing the browser address printed by that command.

If you changed the file's name or moved it, stop the old preview with `Ctrl+C` and start it with the new path.

## It says the port is in use

This is usually harmless. Another local preview is using that address, so mdeck chooses the next available port. Open the address shown in the terminal, for example `http://localhost:5174/`.

“Re-optimizing dependencies” is also a normal development message after mdeck's setup changes. You do not need to do anything.

## It mentions files in the public directory

This warning can appear for deck-local layout files in the current slide development server. It comes from how that server serves the presentation folder. If the slides render, you do not need to rewrite the paths suggested in the warning.

It is a known slide-preview configuration issue; the documentation server is separate. If a layout fails to render, check for a more specific error below the warning and run `mdeck check my-talk.md`.

## A picture is missing

Check its path relative to the slide file, including capital letters. For `./img/garden.jpg`, there must be an `img` folder beside the slide file with `garden.jpg` inside it.

Run `mdeck check my-talk.md` for a list of missing local assets. If you are opening a built presentation, keep the whole output folder together.

## There is a settings error

A message such as `my-talk.md:12:1` points to line 12, column 1 of your file. Look there for a missing quote, an incorrect setting name, or inconsistent spaces.

Use spaces rather than tabs. Quote text with punctuation, such as `title: "Plans: a fresh start"`.

For new slides, a settings block should begin with `:::meta` and end with `:::`. Content goes underneath it. A notes or slot block also needs its own closing `:::`.

## Text is missing or does not fit

A slide has a fixed amount of space. Split a long explanation over two slides, shorten a paragraph, or try a simpler layout. `mdeck check my-talk.md --render` lists the slides whose content does not fit, with the line each starts on.

If you see an “unknown region” error, check that the layout supports the named area you used. For example, `left` and `right` work with `split`, but not with `title`.

## The colors change back

Appearance changes in the presenter view are temporary. Save the theme and palette you want in your slide file's settings. See [Change the look](appearance.html).

## A video or live example does not work offline

Online videos and live Python need a network connection. A self-contained build embeds local media; it does not download an entire external service. Use a local video file if you need to play it offline.

## Phones cannot open the poll

The QR code points at your computer when you present with `mdeck run my-talk.md --network`. The phones must be in the same network. Many large Wi-Fi networks, often at universities, do not let devices reach each other, even when both are connected.

Try a phone hotspot that both your computer and the phones join, or use a server on the internet as described in [Ask your audience](audience.html#use-it-in-a-real-session). If the slide says phones cannot reach it, you started without `--network`.

## I want an earlier version of my slide file

Before its first change in each session, the visual editor saves a copy of the file in a `.mdeck-backups` folder next to it, named with the date and time. Open the copy you want, and copy the text you need back into your slide file. For a `.mdeck` file, the copies are whole `.mdeck` files. The folder may be hidden in your file manager because its name starts with a dot.

## A component from another folder is missing

If a tag such as `<chart />` shows nothing, run `mdeck check my-talk.md`. It reports a folder listed under `components:` that does not exist. Paths are relative to the slide file. The tag is the file name in lowercase: `<chart>` comes from `Chart.jsx` or `chart.jsx`. See [sharing components between decks](components.html#share-components-between-decks).

## Still stuck?

Keep the exact error message and a small copy of the slide that causes it. Include the command you ran and whether the problem happens in the live preview or a built file. Those details make it much easier for someone, or an AI assistant, to help.
