---
theme: neue
palette: cobalt
time: 10m
meta:
  title: "Why is the sky blue?"
  author: "Alex Morgan"
  date: "2026-10-01"
bibliography: refs.bib
reactions: true
---

---
:::meta
layout: full-bleed-image
image: ./img/day.jpg
alt: "Mountain ridges under a clear sky, bluer the farther away they are"
:::
# Why is the sky blue?

:::notes
Ask the room first, and collect two or three answers. "Because of the sea" nearly always comes up.

Look at the mountains too: the farther away, the bluer. It is the same effect.
:::

---
# Air scatters blue light

![White sunlight meets air: blue light goes in all directions, red light passes straight on](./img/scatter.svg)

:::notes
Three clicks: the air, the blue light, the rest.

Wherever you look in the sky, some of this scattered blue light is on its way to your eye.
:::

---
# Blue is scattered *six times* as much as red

<data show="bar" highlight="Blue" caption="Scattering in clean air, red light (700 nm) = 1">
colour, scattering
Violet, 9.4
Blue, 5.9
Green, 3.0
Yellow, 2.1
Orange, 1.7
Red, 1
</data>

:::notes
The wavelengths behind the bars: 400, 450, 530, 580, 610 and 700 nanometres.

Someone will ask why the sky is not violet. That is the slide after next.
:::

---
:::meta
layout: split
:::
# One short law explains it

:::slot left
John Strutt, later Lord Rayleigh, found it in 1871 [@rayleigh1871]. The shorter the wavelength $\lambda$, the stronger the scattering:

$$
I \propto \frac{1}{\lambda^4}
$$
:::

:::slot right
```javascript live editable
const red = 700
const blue = 450

const times = (red / blue) ** 4
console.log(times.toFixed(1))
```
:::

:::notes
Press Run, then change blue to 400 for violet and run it again.
:::

---
:::meta
layout: split
:::
# So why is it not violet?

:::slot left
:::steps
1. The sun sends out **less violet** than blue.
2. The upper air **absorbs** part of it.
3. Our eyes are **less sensitive** to it.
:::
:::

:::slot right
:::tip Try it tonight
Shine a white torch through a glass of water with a few drops of milk. From the side the water looks bluish, and the light that comes through looks orange.
:::
:::

---
:::meta
layout: full-bleed-image
image: ./img/sunset.jpg
alt: "The sun just above mountain ridges in an orange sky"
:::
# At sunset, the blue is gone.

:::notes
The light has come a long way through the air, and the blue has been scattered out on the way. The next slide shows how long.
:::

---
# Low sunlight crosses *38 times* as much air

<data show="line" x="height" highlight="0°" caption="Air the sunlight crosses, sun overhead = 1 (Kasten and Young, 1989)">
height, air
90°, 1
60°, 1.2
30°, 2.0
20°, 2.9
10°, 5.6
5°, 10.3
0°, 38
</data>

:::notes
The horizontal axis is the height of the sun above the horizon.

The blue light is scattered out of the beam, and yellow, orange and red are left.
:::

---
# What colour is a sunset on *Mars*?

<poll room="mars" options="Red|Yellow|Blue|Green" answer="Blue" />

:::notes
Let everyone vote before you go on. Press **J** to show the join code. The tick shows the right answer.
:::

---
:::meta
layout: full-bleed-image
image: ./img/mars.jpg
alt: "Illustration: a small sun with a blue glow over the brown plains of Mars"
:::
# On Mars, the sunset is blue.

:::notes
The air on Mars is thin and full of fine dust. The dust makes the sky brownish by day. Its grains are just the right size to send blue light almost straight on, so the sky glows blue around the setting sun.

The picture is an illustration. The Curiosity rover photographed a real one in 2015.
:::

---
# Three skies, one sun

| | Air | Sky by day | Sunset |
|---|---|---|---|
| **Earth** | Thick and clear | Blue | Red |
| **Mars** | Thin and dusty | Brownish | Blue |
| **Moon** | Almost none | Black | No colours |

---
:::meta
layout: focus
:::
# A blue sky is sunlight that took a *detour*.

:::notes
Leave this one up for the questions.
:::
