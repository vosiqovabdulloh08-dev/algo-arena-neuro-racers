# Algorithm playground: two projects, zero dependencies

Pure JavaScript (no npm packages) + a Node server with a built-in SQLite database.
Needs **Node 22+** (`node:sqlite`).

## 1. Neuro Racers: cars that learn to drive (genetic algorithm)
60 cars with 5 distance sensors and a tiny neural network (74 numbers) start with random brains.
The best ones breed (crossover + mutation) and after some generations they drive a fast lap.
Race the best brain yourself (arrow keys). Brains are saved in SQLite (hall of fame).

```
cd neuro-racers
node server.js     # http://localhost:3001
```

## 2. Algo Arena: algorithms you can watch
Robot maze (BFS, Dijkstra, A*, Greedy raced on one maze), Snake with an autopilot,
Sort race (5 sorting algorithms side by side), Conway's Game of Life. Scores and runs go to SQLite.

```
cd algo-arena
node server.js     # http://localhost:3000
```

Open the address in a browser. Do not open index.html by double-click: the database needs the server.
