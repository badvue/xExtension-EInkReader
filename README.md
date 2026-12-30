# E-Ink Reader for FreshRSS

A [FreshRSS](https://github.com/FreshRSS/FreshRSS) extension that gives e-ink web browsers, including the Kindle browser, a simple reading interface. Pages are built on your server.

**JavaScript:** the default **Pages** mode (book-like page turns) **requires JavaScript**. **Scroll** mode works without it. A few small scripts, served from your own FreshRSS, also update buttons in place and save settings as you tap them.

## Features

- Home screen: Posted today, Unread, Starred, Search, Feeds, Settings and labels
- Article lists by category, feed or label
- Sort by newest, oldest, publication A–Z or Z–A
- Mark one article, a page or a whole list as read; your place in the list is kept
- Previous and next article, star, and labels
- Tap a publication name to see its articles
- Fetch new articles, subscribe and unsubscribe
- Article lists and articles can turn as pages; text size and font are in the article menu. Read articles as pages (tap or swipe to turn) or as a scrolling page
- Estimated reading time in lists, and the publication and title at the foot of each page
- Search, including quoted phrases
- Settings for text size, articles per page, spacing, images, mark-on-open, default order, reading mode, serif or sans serif font and theme (auto, light or dark; auto follows the device where the browser reports it)

## Screenshots

Read your FreshRSS feeds on an e-ink screen with a
clean interface designed for Kindle and other e-ink browsers.

## Screenshots

Read your FreshRSS feeds on an e-ink screen with a
clean interface designed for Kindle and other e-ink browsers.

<table>
  <tr>
    <td align="center">
      <strong>Home</strong><br><br>
      <img src="assets/Home.png" width="300" alt="E-Ink Reader home screen">
      <br><br>
      <em>Quick access to unread articles, starred items, feeds and search.</em>
    </td>
    <td align="center">
      <strong>Article List</strong><br><br>
      <img src="assets/Article-List.png" width="300" alt="E-Ink Reader article list">
      <br><br>
      <em>Browse feeds and find something to read.</em>
    </td>
  </tr>
  <tr>
    <td align="center">
      <strong>Reading View</strong><br><br>
      <img src="assets/Article.png" width="300" alt="E-Ink Reader reading view">
      <br><br>
      <em>Distraction-free reading with article navigation.</em>
    </td>
    <td align="center">
      <strong>Settings</strong><br><br>
      <img src="assets/Settings.png" width="300" alt="E-Ink Reader settings">
      <br><br>
      <em>Customize the reading experience.</em>
    </td>
  </tr>
</table>

## Install

1. Put this folder in FreshRSS's `extensions/` directory, named `xExtension-EInkReader`.
2. As an admin, enable **E-Ink Reader** under Settings → Extensions.
3. On the e-reader, open your FreshRSS address with `?c=eink` added, for example `https://example.com/i/?c=eink`. Sign in and bookmark it.

## Reading in pages

Tap the right side of the screen for the next page and the left third for the previous one. Tap near the top, or **Menu**, for the buttons and labels. Choose **Scroll** under Settings to turn this off.

## Notes

- A list holds up to 500 articles. In Pages mode, the screen size decides how many rows show at once.
- **Fetch new** refreshes up to 20 feeds at a time.
- Unsubscribing removes the feed and its articles from FreshRSS.
- If signing in gives a 403 error, clear the browser's cookies and try again.

## Security

This extension has **not been independently security audited**. It relies on FreshRSS for login and protection of form submissions, so keep FreshRSS updated and serve it over HTTPS. Images in articles load from their original sites; turn them off in Settings to avoid that.

## Compatibility

Page mode has been used on a real Kindle browser and in regular web browsers. Also tested with FreshRSS 1.31.2-dev, PHP 8.3 and SQLite, using simulated browser requests and screenshots.

## Credits and licence

Maintained by Samuel Fehling. The code was written by Claude, an AI model made by Anthropic, at his direction.

Licensed under the [GNU AGPL-3.0](LICENSE).

This project is not affiliated with or endorsed by Amazon or the FreshRSS project. Kindle is a trademark of Amazon.
