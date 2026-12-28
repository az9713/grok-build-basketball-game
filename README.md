# Night Court

A five-on-five basketball game for the browser. Full court, bouncing ball, shot clock, and one-player control.

**Play:** [https://az9713.github.io/grok-build-basketball-game/](https://az9713.github.io/grok-build-basketball-game/)

How to play: [docs/how-to-play.html](https://az9713.github.io/grok-build-basketball-game/docs/how-to-play.html)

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

## Play

1. Choose clubs and difficulty, then **Tip off**.
2. Move with **W A S D** or the arrow keys. Hold **Shift** to sprint.
3. **Space** or **J** passes toward a teammate.
4. Hold **K** and release to shoot. The ball follows an arc and can hit rim or backboard.
5. **L** gathers the dribble. Move after a gather and it is a travel.
6. **E** steals. **F** jumps. **Q** switches player.
7. **Esc** pauses. **M** mutes.

Home attacks the right basket in the first half. A made shot is 2 or 3 depending on the line. Fouls can send a player to the free-throw line.
