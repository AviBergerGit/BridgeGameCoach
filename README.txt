Bridge Game Coach 4.0.1

Open index.html in a browser (double-click it). The whole app is inside that one file:
styles, card images and code, so it runs with no server and no internet connection.
Cloud save needs internet; without it the app still plays and keeps the game in the page.

src/ holds the source the hosted version is built from:
  src/App.tsx, src/main.tsx   the page shell
  src/style.css               base styles
  src/bt/                     the game: main.js (screens), engine.js (rules and deal
                              generation ported from the original WPF app), cards.js,
                              hand.js, defence.js, estimation.js, store.js (cloud save),
                              config.js, releasenotes.js, img/ (card images)

Version 4.0.1. Game types: major, minor, slam, grand slam, competitive bidding, weak two,
preemptive 3 and 4, take out double, and the minimal variants - all set in Settings.
