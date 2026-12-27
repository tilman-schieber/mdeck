---
theme: work
time: 8m
meta:
  title: "The city garden after one season"
  author: "Alex Morgan"
  organization: "Garden team"
  date: "2026-10-01"
---

---
:::meta
layout: title
:::
# The city garden after one season
## What grew, what did not, and what comes next

:::notes
Welcome everyone. This takes eight minutes, with time for questions at the end.
:::

---
# This season in figures

<data show="stat">
measure, value
Volunteers, 42
Beds planted, 18
Harvest in kg, 310
</data>

:::notes
The harvest is the figure to remember: twice what we planned.

`show="stat"` is for one to four numbers people should take home.
:::

---
# The harvest peaked in August

<data show="bar" highlight="Aug">
month, kg
Jun, 35
Jul, 80
Aug, 125
Sep, 70
</data>

:::notes
June was late because of the cold spring.

`show="bar"` compares amounts. `highlight="Aug"` picks out the one the heading talks about; the others fade.
:::

---
# We harvested *twice* what we planned

<data show="line" steps="series" caption="Harvest since June, in kg">
month, planned, harvested
Jun, 20, 35
Jul, 60, 115
Aug, 120, 240
Sep, 155, 310
</data>

:::notes
Let the plan stand alone for a moment, then press the key for the harvest: `steps="series"` shows one line at a time.

`show="line"` is for change over time.
:::

---
# Tomatoes were the disappointment

<data show="bar" orientation="horizontal" sort="kg desc" highlight="Tomatoes">
crop, kg
Beans, 84
Courgettes, 96
Herbs, 12
Potatoes, 58
Salad, 41
Tomatoes, 19
</data>

:::notes
A bar chart again, lying on its side and sorted: `sort="kg desc"`. The rows in the file can stay in any order.
:::

---
# They stood in the *shade*

<data show="scatter" x="hours of sun a day" y="kg from the bed" labels="bed" caption="Six beds of the same size, July and August">
bed, hours of sun a day, kg from the bed
Tomatoes, 3.5, 9
Salad, 4.5, 16
Herbs, 5, 14
Potatoes, 6.5, 27
Courgettes, 7, 38
Beans, 7.5, 34
</data>

:::notes
Each point is a bed. The further right, the more sun; the higher, the more harvest.

`show="scatter"` puts two measurements against each other, and `labels="bed"` names the points.
:::

---
# In July we were too few

<data show="heatmap" height="330" caption="Volunteers on an average day">
day, Jun, Jul, Aug, Sep
Wednesday, 6, 2, 5, 7
Friday, 5, 1, 4, 6
Saturday, 14, 5, 12, 15
</data>

:::notes
Look at the second column: July is pale from top to bottom, even on Saturdays.

`show="heatmap"` is for a grid of numbers where the pattern matters more than each value.
:::

---
# We stayed within the budget

<data unit="CHF" highlight="Total">
item, planned, spent
Soil and compost, 900, 860
Tools, 400, 520
Seeds and plants, 350, 310
Water, 250, 190
Total, 1900, 1880
</data>

:::notes
Only the tools cost more than planned: some went missing and had to be replaced.

Without `show`, the numbers are a table: the best choice when people want the exact values.
:::

---
# What comes next

:::diagram timeline
- January
  - Order seeds
- March
  - Build two more beds, in the sun
- April {accent}
  - Open on the first Saturday
- July
  - A rota for the holidays
:::

:::notes
Each step answers something from the charts: the shade, and the empty July.
:::

---
:::meta
layout: focus
:::
# Come and dig with us.
