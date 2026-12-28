# Night Court

A five-on-five basketball game for the browser. Full court, bouncing ball, shot clock, and one-player control.

**Play:** [https://az9713.github.io/grok-build-basketball-game/](https://az9713.github.io/grok-build-basketball-game/)

How to play: [docs/how-to-play.html](https://az9713.github.io/grok-build-basketball-game/docs/how-to-play.html)

Player movement math: [docs/player-movement.html](https://az9713.github.io/grok-build-basketball-game/docs/player-movement.html) (each equation has a short justification)

Development journey: [DEVELOPMENT-JOURNEY.html](https://az9713.github.io/grok-build-basketball-game/DEVELOPMENT-JOURNEY.html)

The architecture follows the football findings in `docs/football-game-learnings.html`: simulation without graphics, a seeded 60 Hz step, one ball integrator, and a procedural arena.

## Run

```
npm install
npm start
```

The game opens at `http://localhost:5280`.

```
npm test
npm run matches
```

```
npm run phone
```

`npm run phone` builds the game and serves it on the local network. Open the printed address on a phone on the same Wi-Fi.

## First match

1. Choose **You play: Home**, **Rookie**, **Automatic** switch, then **Tip off**. On a phone held upright, use the menu first, then turn the phone sideways. The match waits until you turn.
2. Find the orange ring and the arrow above your player. The card shows the name and stamina. Use **Pause** or **Esc** to stop.
3. Home attacks the right basket in the first half.
4. If the ball is yours, hold a direction and press **Space** to pass. A longer hold looks farther down that line.
5. Move with **W A S D**. Hold **Shift** to sprint.
6. Near the basket, hold **K** and release to shoot.
7. On defense, the game can switch you to a closer player. **Q** switches yourself. **E** steals. **F** jumps.
8. **C** changes camera. **R** replays when play is stopped. **Esc** pauses. The pause menu shows the box score and can substitute the most tired player.
9. **M** mutes sound. **V** mutes commentary.

## Play on a phone

1. Open the play link and turn the phone sideways.
2. On an iPhone, use Share and **Add to Home Screen**, then start from that icon to hide the Safari bars.
3. Left thumb moves. Buttons change with possession. Tap a teammate to pass or switch. **View** changes camera. **II** pauses.

Home attacks the right basket in the first half. A made shot is 2 or 3 depending on the line. Fouls can send a player to the free-throw line.
