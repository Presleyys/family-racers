# 🏁 Family Racers

A cheerful 3D kart racing game for the whole family, right in the browser. Put it on
a computer or TV, and race with the keyboard or use your phones as controllers.
Nothing to install.

![The big screen, with two phones as controllers](screenshots/tv-and-phones.jpg)

## How to play

1. Open the game on a computer, ideally one connected to a TV.
2. Join the race:
   - **On a phone or tablet:** scan the square code and type your name.
   - **On the keyboard:** click **Play with the keyboard**. One person can do this.
3. Choose a driver, a map and the type of race, then press **Start race**.

Up to 6 people can play, each with their own part of the screen. Add computer racers to
fill the grid up to 8.

Your kart drives itself forward, so you only have to steer.

| | Phone | Keyboard |
|---|---|---|
| Steer | Slide your thumb on the dark pad | ← → or A D |
| Drift, then let go for a boost | Hold **Drift** in a bend | Hold Space in a bend |
| Trick in the air | The same button | Space |
| Use an item | Red button | Enter or E |
| Brake | **Brake** | ↓ or S |

**Steering help** is there for anyone who finds the steering hard. Each person picks their own:

- **Off:** you do all the steering.
- **Some:** the kart leans into bends a little and stays on the road more easily.
- **Lots:** the kart takes the bends by itself and never falls off. You choose your side of the road, and which way to go at a fork.

More help means a lower top speed, so it isn't an unfair advantage.

On the big screen, M turns the sound off and F shows the frame rate. If a computer or TV can't
keep up, the game makes the picture slightly softer by itself to stay smooth.

## What's in it

![Four people racing through Harbour Town](screenshots/split-screen.jpg)

- Ten maps, from a beach and a candy valley to space, an airport and four based on real race tracks
- Ten drivers, seven kinds of item, shortcuts, jumps and moving hazards
- Single races, Grand Prix, teams, and mystery races with a surprise twist
- Mirror and night versions of every map
- Lap records, and silly awards after every race

## Good to know

- Keep the game's tab in front. The race waits while you look at another tab.
- Records are saved in your own browser. Nobody else sees them.
- It needs a fairly recent browser with 3D graphics (WebGL).
- iPhones and iPads can't vibrate from a web page, so the vibration button is hidden there.

**If a phone can't join**

- Put the phone and the computer on the same Wi-Fi. Guest networks often stop devices talking to each other.
- Turn off any VPN on either one.
- If the browser asks to find devices on your local network, allow it.
- You can always play with the keyboard.

## How it works

There is no game server. The race runs inside the page on the big screen, and phones
connect straight to it with WebRTC. To find each other, the two pages swap one short
encrypted note through free public message relays (HiveMQ and EMQX). They also ask
Google's or Cloudflare's address service (STUN) for their own internet address. After that,
the driving goes directly between the phone and the big screen.

| File | What it does |
|---|---|
| `index.html`, `tv.js` | The big screen: split screen, menus, results |
| `join.html` | The phone controller |
| `host.js` | Runs the race, and looks after the phones and the keyboard |
| `link.js` | Connects phones to the big screen |
| `game.js` | Driving, items and results. Settings are at the top |
| `maps.js`, `circuits.js` | The tracks |
| `view3d.js`, `sound.js` | The 3D world, and the music and sound effects |
| `content.js` | Lists of drivers and 3D models |

### Run it on your own computer

It has to be served as a website, so opening `index.html` directly won't work. In this folder:

```
python3 -m http.server 8080
```

Then open <http://localhost:8080>. Phones can't join that address, because browsers only
allow these connections on secure (https) pages. The published version works with phones.

## Thanks

- [three.js](https://threejs.org) for the 3D graphics (MIT, `lib/three-LICENSE.txt`)
- [node-qrcode](https://github.com/soldair/node-qrcode) and dijkstrajs for the join code (MIT, `lib/qrcode-LICENSE.txt`)
- [f1-circuits](https://github.com/bacinger/f1-circuits) by Tomislav Bacinger for the race track outlines (MIT)
