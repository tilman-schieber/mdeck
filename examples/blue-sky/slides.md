---
theme: neue
palette: cobalt
time: 15m
meta:
  title: "Why is the sky blue?"
  author: "Alex Morgan"
  organization: "Science after work"
  date: "1 October 2026"
bibliography: refs.bib
nocite: [tyndall1869, rayleigh1899]
hotspots: auto
reactions: true
---

---
:::meta
layout: title
image: ./img/day.jpg
alt: "Mountain ridges under a clear sky, bluer the farther away they are"
:::
# Why is the sky blue?
## Sunlight, air, and a sunset on another planet

:::notes
Ask the room first, and collect two or three answers. "Because of the sea" nearly always comes up.

Look at the mountains too: the farther away, the bluer. It is the same effect.
:::

---
:::meta
layout: chapter
number: 1
part: "By day"
description: What happens to sunlight on its way through the air.
:::
# Blue takes the long way

:::notes
Three short parts: the sky by day, the sky at sunset, and the sky of our neighbours.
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

Someone will ask why the sky is not violet. That comes in two slides.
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

:::notes
Three clicks, one for each reason. All three together make the difference: none of them alone would do.
:::

---
# It took thirty years to be sure

:::diagram timeline
- 1869
  - **Tyndall** sees fine particles scatter blue light
- 1871
  - **Strutt** finds the law
- 1899 {accent}
  - The same man, now **Lord Rayleigh**: air alone is enough
:::

:::notes
Tyndall shone light through a tube with a fine haze in it, and the haze looked blue. For a long time people thought the sky needed dust or droplets for that. It does not: the air itself scatters the light.
:::

---
:::meta
layout: chapter
number: 2
part: "At sunset"
description: The same air, but a great deal more of it.
:::
# Then the blue runs out

---
:::meta
layout: image-text
image: ./img/sunset.jpg
alt: "The sun just above mountain ridges in an orange sky"
:::
# What is left is *orange*

The low sun shines through the air at a slant. On that long way, the blue is scattered out of the light.

Yellow, orange and red get through to you.

:::notes
The blue is not lost: it is somebody else's blue sky, farther west.
:::

---
# The last stretch is the *hard* one

<data show="stat" highlight="km of air at sunset">
what, value
million km of empty space, 150
km of air at noon, 8
km of air at sunset, 320
</data>

:::notes
The kilometres count the air as if all of it were as dense as at the ground. With the sun overhead that is a little over 8 km. At sunset it is 38 times as much, about 320 km.
:::

---
# Low sunlight crosses *38 times* as much air

<data show="line" x="height" highlight="0°" height="440">
height, air
90°, 1
60°, 1.2
30°, 2.0
20°, 2.9
10°, 5.6
5°, 10.3
0°, 38
</data>

Air on the way, by the height of the sun; overhead = 1 [@kasten1989]

:::notes
The blue light is scattered out of the beam, and yellow, orange and red are left.
:::

---
:::meta
layout: chapter
number: 3
part: "Elsewhere"
description: Change the air, and you change the sky.
:::
# Other worlds, other skies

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

:::notes
Go through it row by row. The sun is the same in all three; only the air changes.

On the Moon the sky is black even at noon, because there is nothing to scatter the light.
:::

---
:::meta
layout: focus
eyebrow: "In one sentence"
section: "To take home"
:::
# A blue sky is sunlight that took a *detour*.

:::notes
Leave this one up for the questions.
:::

---
# Sources

<bibliography />

:::notes
This list writes itself from the works cited on the slides, and the two that `nocite` adds for the timeline.
:::
