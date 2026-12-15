# Runner physiology

How `run-session.js` turns effort into speed, stamina and heart rate, and where each number comes from. Where no
study gives a value, it is marked *tuned for play*.

| Part | Science | In the game |
|---|---|---|
| Critical speed (CS) | Recreational runners race 5 km at about 99% of CS (12.0 vs 12.1 km/h, 25.3 min), and CS explains 90% of 5 km time ([Peak velocity vs CS, 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8291129/)) | `RUNNER.cs` 3.6 m/s (4:38/km) |
| D′, the reserve above CS | ~25,000 recreational marathoners on Strava: CS 3.69 ± 0.57 m/s, D′ 136 ± 39 m ([Smyth & Muniz-Pumares, 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7664951)) | `RUNNER.dPrime` 140 m |
| Spending and refilling D′ | Above CS, D′ falls by (v − CS) a second; below CS it refills exponentially. Over ground, τ was 119 s after light recovery and 336 s after heavy ([Exercise tolerance during intermittent running](https://pmc.ncbi.nlm.nih.gov/articles/PMC6969867/)) | Skiba's differential form: refill rate (CS − v)/D′, so τ ≈ 140 s at Easy and ≈ 330 s at Steady. Out of D′, the runner is held to 0.88·CS until a fifth is back (*tuned for play*) |
| Hills | Cost of running Cr(i) = 155.4i⁵ − 30.4i⁴ − 43.3i³ + 46.3i² + 19.5i + 3.6 J/kg/m, measured from −45% to +45% ([Minetti et al., 2002](https://iris.unibs.it/retrieve/ddc633e4-3c03-4e2e-e053-3705fe0a4c80/Minetti%20JAP%202002.pdf)). Real runners gain much less downhill than that: the cost is back to the flat value by about −18% ([Strava GAP, reverse-engineered](https://aaron-schroeder.github.io/reverse-engineering/grade-adjusted-pace.html)) | `gradeCost(g)`: Minetti's ratio uphill; downhill 1 + 14.8·g·(g + 0.18), cheapest (0.88) at −9%. An effort holds its metabolic cost, so the speed is the flat speed divided by the cost |
| Heart rate | Daniels' oxygen cost VO₂ = −4.60 + 0.182258v + 0.000104v² (v in m/min) and the share of VO₂max held for t minutes, 94% for 25 min ([Daniels' formula](https://notes.billmill.org/fitness/calculating_v02_max.html)) | `oxygenCost`, `vo2max` (CS's cost / 0.94). Heart rate follows the share of VO₂ reserve, rising towards its maximum as D′ is spent (the VO₂ slow component). The lag (30 s rising, 60 s falling) is *tuned for play* |
| Changing speed | Sprint acceleration follows v = vmax·(1 − e^(−t/τ)) with τ about 1–1.3 s ([Furusawa, Hill & Parkinson, 1927, "The dynamics of 'sprint' running"](https://scilit.com/publications/49800695d63c29d8520c81bfa06b9d1d); [Biomechanics of sprint running](https://en.wikipedia.org/wiki/Biomechanics_of_sprint_running)) | The speed eases to its target with `EASE` = 1.2 s, for every change of effort. The grade is read over 16 m (`SPAN` 8 m each way in `coursePose`), so a 15 cm kerb is under 1% and not a hill, and the hill's cost is felt over `FEEL` = 3 s (*tuned for play*: runners hold an effort over a rise rather than react to each metre). The HUD's pace is the last 5 s (`recentSpeed`), as a watch shows it |
| Cadence | Self-selected stride frequency 77, 79 and 80 strides/min at 2.38, 2.6 and 2.9 m/s ([PMC5653196](https://pmc.ncbi.nlm.nih.gov/articles/PMC5653196)) | `cadence(v)` = 120·(1.09 + 0.097v) steps/min, the rate the runner's legs already animate at |

## Efforts

Each effort is a share of the body's CS on the flat (Easy 0.72, Steady 0.88, Push 1.04) and Sprint a share of top speed
(0.93 of `vmax`, 7 m/s), so a fitter body is faster at every effort. With the default runner, Steady runs 5 km in about
26 min without touching D′; Push in about 23 min, with D′ nearly gone at the end; a sprint empties D′ in about 50 s
(about 320 m).

## Starting level and age

The runner creation screen (`runner-card.js`) chooses the body a first run starts from. Critical speed and D′ sit
about the spread of the Strava marathoners above (CS 3.69 ± 0.57 m/s, D′ 136 ± 39 m):

| Level | CS | D′ | Top speed | Resting HR | 5 km at 99% of CS |
|---|---|---|---|---|---|
| New to running | 2.9 m/s (5:45/km), about 1.4 SD below | 110 m | 6.2 m/s | 70 | about 29 min |
| Regular runner (`RUNNER`) | 3.6 m/s (4:38/km) | 140 m | 7 m/s | 60 | about 23½ min |
| Club runner | 4.4 m/s (3:47/km), about 1.4 SD above | 175 m | 7.8 m/s | 50 | about 19 min |

Top speed and resting heart rate are *tuned for play*. Age sets the maximal heart rate by
[Tanaka, Monahan & Seals (2001)](https://pubmed.ncbi.nlm.nih.gov/11153730/), 208 − 0.7·age, so the default age of 29
gives `RUNNER`'s 188. Height only sizes the runner: the cost of running is per kilogram, so it changes no speed.

## A body that trains

`runner-body.js` keeps the runner between sessions (`sedan-runner-v1`) and builds the body each run starts with.

| Part | Science | In the game |
|---|---|---|
| Training load | Banister's TRIMP: minutes × heart rate reserve share × 0.64·e^(1.92·share) | `trimp`, summed every substep as `run.load`. A steady 5 km scores about 58 |
| Fitness and fatigue | Banister's impulse-response model: fitness with a 42-day time constant, fatigue with 7 days, form = fitness − fatigue ([TrainingPeaks](https://www.trainingpeaks.com/learn/articles/the-science-of-the-performance-manager/)) | `ctl`, `atl` by game days: a finished run or a rest day ends one (`season.js`). Form: Fresh above +5, Ready down to −10, Tired to −30, then Very tired |
| Critical speed gains | Untrained people gain 10–30% over 6–8 weeks; highly trained runners only about 2% in a season ([Seasonal CS in trained runners](https://core.ac.uk/download/219374046.pdf)) | `cs` = 3.6 × (1 + 0.3 × (1 − e^(−ctl/40))). A 5 km every other day for 8 weeks gives about +13% |
| D′ gains | W′ rose 49% in untrained cyclists over 8 weeks of intervals; trained runners' D′ barely moves (same source) | `dPrime` grows with the 42-day average of metres run above CS, up to +50% |
| Top speed | *Tuned for play* | `vmax` grows with sprint seconds, up to +10% |
| Detraining | VO₂max fell 7% in the first 3 weeks without training and levelled off 16% below trained by 8 weeks ([Coyle et al., 1984](https://pubmed.ncbi.nlm.nih.gov/6511559/)) | Gains follow `ctl` down: three weeks off keeps about two thirds of them |
| Tired legs | A fatigued athlete performs below their fitness (Banister) | *Tuned for play*: when fatigue passes fitness, a run starts with up to 40% less D′ (`fresh`) |

Load past 300 a day counts for nothing, so one long evening of runs can't buy a month of fitness.

## Workouts

`workouts.js` lays each session out in metres at the run's own efforts, so every target pace comes from the runner's
body and moves with their fitness. A step is judged on the flat-equivalent speed (`run.flat`: speed × the grade's cost),
so a hill doesn't count against a runner holding the right effort. The first `GRACE` (4 s) of each step is not judged,
and within `BAND` (±6%) of the target counts as on it. Hard steps count double in the verdict: Nailed it from 85%, On
target from 65%. The thresholds are *tuned for play*. Auto pace and Finish now run each step at its effort
(`planEffort`), so they follow a plan as well as a careful player would: hills and an empty reserve still cost them.

| Workout | Science | In the game |
|---|---|---|
| Easy run | Daniels' Easy running, about 59–74% of VO₂max, builds the aerobic base and recovery ([Daniels' Running Formula, ch. 4](https://cdbaca.github.io/ssg/reading-daniels-running-formula-chapter-4.html)); well-trained endurance athletes do about 80% of their sessions easy ([Seiler, 2010](https://pubmed.ncbi.nlm.nih.gov/20861519/)) | 3 km at Easy (0.72·CS): load into fitness with little fatigue |
| Tempo | Daniels' Threshold running, comfortably hard for 20 minutes or so, below CS in the heavy domain | 1 km Easy, 2 km at Steady (0.88·CS, between marathon and threshold pace), 500 m Easy: the most load per minute that leaves D′ whole, so it mostly grows fitness and critical pace |
| Intervals | Daniels' Interval running, at about 3–5 km race pace (95–100% of VO₂max) with jog recoveries; repeated work above CS raised W′ by about half in untrained cyclists ([Seasonal CS in trained runners](https://core.ac.uk/download/219374046.pdf)) | 5 × 400 m at Push (1.04·CS, about 3 km race pace) with 200 m Easy: metres above CS (`hard`), which grow D′ |
| Long run | Daniels' long run at Easy pace, up to about a quarter of the week's distance or 150 minutes, builds endurance (Daniels' Running Formula) | 8 km at Easy: the most load the game's easy pace gives, still with little fatigue (*tuned for play*: the length) |
| Progression | A run that speeds up through its second half, a common way to practise finishing strong on tired legs (Pfitzinger & Douglas, *Advanced Marathoning*; from memory) | 2 km Easy, 2 km Steady, 1 km Push, 500 m Easy: load and some metres above CS at the end (*tuned for play*) |
| Strides | Short, fast, relaxed repetitions with full recovery (Daniels' Repetition running) | 6 × 100 m Sprint with 200 m Easy: seconds near top speed (`sprint`), which grow `vmax` (*tuned for play*) |

## The race plan

`race-plan.js` follows the usual shape of a club runner's week: two hard days (intervals on Tuesday, tempo on
Thursday) with easy days between, strides before the weekend and the long run on Sunday, a progression run instead
when the goal is a 5 or 10 km. A less fit runner (fitness under 35, then under 15) rests on Monday, then on Friday too,
since most beginner plans run three or four days a week. Every fourth week back from the race is lighter (easy runs in
place of the hard ones), the usual three-up, one-down build, and the race week drops the long run; the last three days
are easy, strides, rest, a short taper that keeps speed without adding fatigue. A hard session missed in the last two
days moves onto the next easy or rest day, as a coach would shuffle the week. Form has the last word, as fatigue would
in a real plan: Tired turns a hard session easy and moves nothing, Very tired means rest. These are rules of thumb,
*tuned for play*, not a coaching model.

The best time today is the critical speed model the run itself uses: the fastest steady pace that empties D′ on the
line, t = (d − D′)/cs, never faster than vmax. It is the game's own limit, so it is fair for a 5 and 10 km; for a half
or full marathon it is optimistic, as the model has no glycogen or long-run fatigue, and critical speed is usually
fitted to efforts of a few minutes to about half an hour.

## Gear

`gear.js` keeps the runner's gear (`sedan-runner-gear-v1`). Shoes are real models with
[RunRepeat](https://runrepeat.com/catalog/running-shoes)'s lab measurements (men's size): weight, heel stack, drop and
forefoot energy return, read on 2026-12-15. Studies cited without a link are from memory and still to be linked.

| Part | Science | In the game |
|---|---|---|
| Shoe mass | About 1% more energy per 100 g added to each shoe (Frederick 1984; Hoogkamer et al. 2016) | Economy against a 250 g trainer: `(250 − g)/100 × 1%` |
| Super shoes | Carbon plate and PEBA foam saved about 4% in the first lab study at matched mass (Hoogkamer et al. 2018, *Sports Medicine*); later studies of several models 2.7–4.2% | `PLATE`: 3% for super shoes; super trainers 1% (*tuned for play*) |
| Economy to speed | A 4% economy saving gives about 2.6–3.4% faster at the same metabolic rate, less at higher speed (Kipp, Kram & Hoogkamer 2019) | `SPEED_SHARE` 0.75 on `cs` and `vmax` (`gearBody`) |
| Ageing foam | Cushioning falls fast: about a quarter of the shock absorption gone by 80 km and a third or more by 400–800 km ([Cook et al. 1985](https://pubmed.ncbi.nlm.nih.gov/4025676/)); how fast a super shoe's saving fades is barely studied | *Tuned for play*: the plate's share whole to 160 km (RunRepeat's estimate of a super foam's best window), half by 500 km, gone by 800 km |
| Worn-out shoes | Not measurably slower | *A game rule*: past its `life` a pair adds up to 15% to each run's training load (`loadShare`), so fatigue builds faster |
| Wrist heart rate | Optical wrist sensors lag and lose accuracy at high intensity; chest straps track ECG closely (Gillinov et al. 2017, *MSSE*) | `wristHr`: an 8 s lag and up to ±12 bpm drift at the hardest efforts |

## Race day

| What | Evidence | In the game |
|---|---|---|
| Rivals | The same model as the runner: critical speed, D′ and top speed | `raceField`: 29 to 59 rivals by the race's distance (`FIELDS`), behind them the pack (`racePack`, up to 8000 in a marathon), each at one even pace, finish times log-normal round 1.25× the rivals' median, as mass-race finish times are skewed to the slow end, critical speed 1.06 × the runner's *starting* level (`FIT`, about four weeks of the plan) spread ±6%, D′ 0.75–1.3× and top speed 0.93–1.07×, seeded by the race, so the field doesn't follow your training and training moves you up it |
| Pacing | Even pacing with a fast finish is the usual pattern of distance races (Abbiss & Laursen 2008, *Sports Medicine*) | `racePick`: Push while the reserve stays above an even spend down to 30% at the line (shifted by each rival's `bold`), else Steady; Sprint once the reserve left would last to the line (`kick`) |
| Drafting | Running 1 m behind another runner at 6 m/s took away most of the air resistance, which costs about 8% of the energy at that speed (Pugh 1971, *J Physiol* 213) | `draftAt`: up to 6% (`DRAFT`) off the running cost from 0.5 to 2 m behind a rival, fading to 3 m, times (speed / 6 m/s)²; `advanceRun`'s `draft` |

## Heat and cold

Each game day has its weather at the run's place (`climate.js`, from monthly climate normals: see
[the climate data](#the-weather-of-a-day)), and the run is in its air: `newRun(goal, body, air)` with
`air = { temp, humidity }`. `heatOf(air)` says what it does; rivals (`raceRival`) and simulated days (`simulateDays`)
run in the same air.

| What | Evidence | In the game |
|---|---|---|
| Heat stress | The wet bulb globe temperature (WBGT) weighs air temperature with humidity; the ACSM's approximation from air temperature and vapour pressure, `0.567·T + 0.393·e + 3.94`, assumes moderate sun and wind and runs high in some conditions (Brimicombe et al. 2023, [*GeoHealth*](https://pmc.ncbi.nlm.nih.gov/articles/PMC9941479/)) | `wbgt(temp, humidity)` |
| Slower in the heat | Across 1258 races, the best results came at 7.5–15 °C WBGT, and performance fell 0.3–0.4% for each °C of WBGT outside it (Mantzios et al. 2022, [*MSSE* 54:153](https://pmc.ncbi.nlm.nih.gov/articles/PMC8677617/)); marathon times slow progressively from 5–10 °C WBGT upwards, slower runners the most (Ely et al. 2007, [*MSSE* 39:487](https://experts.umn.edu/en/publications/impact-of-weather-on-marathon-running-performance/)). Critical power fell 6.5% at 36 °C against 18 °C (Bourgois et al. 2023, *Eur J Sport Sci*) | Critical speed × (1 − 0.4% per °C WBGT over 15, `HOT`), at least 0.8; efforts and workout targets are shares of it, so paces slow as runners on feel and heart rate slow |
| Cold | The same 0.3–0.4% a °C below the best band (Mantzios et al. 2022); the cold side is flatter in Ely et al. (2007) | *Kept modest*: 0.2% per °C of WBGT under 5 °C (`COLD`), about 0 °C air |
| Cardiovascular drift | Over 15–45 min of steady exercise heart rate climbs and stroke volume falls, more at 35 °C than 22 °C, with VO2max falling with it (Lafrenz et al. 2008, *MSSE* 40:1065) | `drift`: the heart rate reserve share climbs 0.03% a minute per °C WBGT over 15 (about +11 bpm in half an hour at WBGT 25 °C; *our estimate*, the studies report it in cycling); the lower critical speed also lowers VO2max, so the same pace takes a higher heart rate |
| D′ recovery in the heat | Not measured directly: studies disagree even on whether W′ (D′) itself shrinks in the heat (Bourgois et al. 2023: +12%, likely the model fit; Kaiser et al. 2021: no change) | *A game rule*: the reserve refills 2% slower per °C WBGT over 15, at least 60% of the cool rate (`refill`) |
| What it cost | Times go as 1 / critical speed | `heatCost(run)` = time × (1 − share kept), the results card's Heat or Cold chip |

Hotter runs at the same pace take a higher heart rate, so they also carry more training load (`trimp`).

### The weather of a day

`climate.js` `NORMALS` are 1991–2020 monthly normals for every race city and featured place, from Open-Meteo's
[historical weather API](https://open-meteo.com/en/docs/historical-weather-api) (ERA5 reanalysis, CC BY 4.0), built by
`tools/climate-normals.mjs`: the mean daily high and low, the mean of each day's lowest relative humidity (the
afternoon's) and the share of days with at least 1 mm of rain or snow. ERA5's cells are about 25 km across, so city
highs read a degree or so low. The training park takes the mean of Paris, London and Amsterdam; anywhere else a rough
band by latitude (`band`). `dayWeather(place, day)` picks, seeded by place and day: the run's temperature (low +
0.9 × the day's range, mid-afternoon) ± up to 9 °C, a wet day as often as the month has them (snow under 1 °C, a
thunderstorm sometimes at 24 °C and more), otherwise sunny, partly cloudy or cloudy, and fog on some cool damp days.
