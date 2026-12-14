# Driving game backlog

Our goal is an interesting, beautiful driving game set in real places. Keep at least **six distinct open tasks** in priority order. The list can cover any part of development, including driving feel, world art, sound, activities, multiplayer, accessibility, performance and tools that help deliver those experiences.

## Keeping the backlog current

When a backlog task meets its acceptance criteria, use the same PR to move it out of the open list, link its completion in the changelog or PR, and propose one new task for **each** task completed. Do this even when more than six tasks are open. Update the scope and asset notes to match. In the PR summary, name the replacement and explain why it belongs at that priority now.

Choose the next idea by asking what the player would notice on their next drive. Use playtest feedback, a gap in the current game or an opportunity the completed work unlocked. Weigh that benefit against effort and dependencies, then insert it where it belongs. A frame-rate fix on a busy street can take priority over a new activity.

## Open tasks in priority order

Realism, graphics and world building lead the list for now: the streets, light and buildings are what every drive shows, so they come before new activities.

- [ ] **Buses in the traffic** — Make buses queue behind the traffic cars ahead of them instead of driving through them, and let the cars behind a bus at its stop pull round it.
- [ ] **Church fronts** — Give churches tall arched windows, a rose window over the door and open belfries with a clock face, instead of a block of flats' windows on a nave under a spire.
- [ ] **Wall-mounted air conditioners** — Add occasional outdoor units on apartment walls, with brackets and a short conduit.
- [ ] **Overhead wires for trams and trains** — Add catenary poles and wires along electrified lines, and station platforms with canopies.
- [ ] **Petrol stations** — Show mapped fuel stations as a canopy and pumps, lit at night: a common roadside landmark.
- [ ] **Raindrop ripples** — Let drops briefly disturb the reflections in puddles while rain falls.
- [ ] **Windblown leaves** — Let gusts sweep fallen autumn leaves along gutters.
- [ ] **Entrance handrails** — Give longer flights of steps a slim handrail that follows the slope.
- [ ] **Photo mode depth of field** — Let a photo focus on the car or a landmark and soften what lies nearer and further, from the depth buffer the ambient occlusion now reads.
- [ ] **Neighborhood photo journal** — Turn exploration into a collection. Players can now photograph shop signs as well as landmarks.
- [ ] **Garage handling tests** — Measure what a car or upgrade changes. Set the reference surface after road handling has been tuned.
- [ ] **Shopfront taxi destinations** — Give passengers a named shop to ask for and drivers a sign to look for on the approach. The shop signs make this possible.
- [ ] **Park and streetside ambience** — Let drivers hear a neighborhood change as they leave a busy road and pass a mapped park. This can be tuned independently of taxi work.
- [ ] **Curbside delivery bonus** — Reuse the parking score at suitable delivery stops. Rank it after the broader improvements because only some destinations have a usable bay.
- [ ] **Route surface preview** — Give drivers advance notice of gravel and cobbled sections when taking a delivery. It helps routed jobs where surface tags are available.
- [ ] **Driver passport** — Give solo drivers a goal for their next outing. Earn a first result, master a maneuver, then take it to another part of the real map. The passport comes last so it can draw on the activities above as they ship.

## Player progression and unlock order

| When | What the player can do |
| --- | --- |
| First drive | Choose the free sedan or VAZ-2101. Take parcel jobs to earn garage money. |
| As cash builds | Buy cars in the garage. The Dacia Logan MCV costs $400, the Škoda Octavia $1,500, the Mazda CX-5 $4,500 and the Volvo S60 R $10,000. Ownership is already in the game. [Car catalog](../car-catalog.js) |
| Senior courier · 12 completed deliveries | Taxi shifts unlock. Take a first passenger in any owned car, including either starter. A player who spends cash on upgrades or map squares reaches this milestone on the same terms. [Delivery ranks](../delivery.js) |

## Playable scope and acceptance

1. **Buses in the traffic.** `buses.js` keeps behind the player and other players' cars ahead in its lane, but not the traffic cars (`createTraffic().cars`), so a bus drives through a car queuing at a light or a junction; traffic stops for the bus's bodies (`railBodies`) only in front of it. Buses should take the traffic cars ahead the way they take the player, without deadlocking a junction (a car across their way still gives way to them), and traffic held behind a bus standing at its stop should pass it where the oncoming lane is clear, as `traffic.js` does round nothing today. **Done when** no bus overlaps a traffic car on a busy line, queues at lights behind them, and a car behind a stopped bus goes round it within a few seconds on a two-way street, while one-way streets and narrow ones wait; the bus and traffic tests pass. [Buses](../buses.js) · [Traffic](../traffic.js)
2. **Church fronts.** Churches (`isChurch` in `church-towers.js`) and their towers take a church facade instead of the classic block's window grid and balconies: tall round-headed windows along the nave, a rose window over the main door on the front facing the street, louvred belfry openings near the top of each tower and a clock face below them (on every side where an `amenity=clock` point lies within the tower, else on the side facing the street). **Done when** a church reads as a church from the street with no balconies or flats' windows, its towers have openings and a clock, the floodlight at night still shows them, and the building programs and draw calls stay as they are. [Buildings](../buildings.js) · [Church towers](../church-towers.js) · [Facade parts](../facade-parts.js)
3. **Wall-mounted air conditioners.** Fit occasional compressor units below or beside apartment windows on suitable blocks in warm climates. **Done when** the brackets meet the wall, the conduit returns to it, units clear shutters and balconies, and the small parts disappear with the other nearby facade details. [Facade parts](../facade-parts.js)
4. **Overhead wires for trams and trains.** Poles every 30–40 m along electrified rails (`electrified=contact_line`, and every tram line), with the contact wire and the span wires, and platforms with canopies at mapped stations. **Done when** the wire follows each curve of the line, poles stay off the carriageway and the sidewalk's walking line, and the pantographs of the trams already drawn touch it. [Rail traffic](../rail-traffic.js) · [Rail cars](../rail-cars.js)
5. **Petrol stations.** A canopy over mapped `amenity=fuel` areas (or round the point), pumps in rows under it, a price board by the street and a lit canopy at night. **Done when** a fuel station in the map shows from the street with its pumps reachable by car, and one inside a building's outline stays out. [Street furniture](../street-furniture.js)
6. **Raindrop ripples.** Add small expanding rings where drops land in puddles on High. **Done when** reflections ripple more often in a storm, settle when the rain stops and stay still on dry ground and snow. [Road reflections](../wet-roads.js) · [Wet surfaces](../world-kit.js)
7. **Windblown leaves.** Gather small groups of fallen leaves under deciduous trees and let the wind shift them along the kerb. **Done when** autumn gusts move leaves toward drains, leaves settle between gusts and traffic lanes stay clear. [Trees](../roadside-trees.js) · [Weather](../weather.js)
8. **Entrance handrails.** Run a metal handrail beside flights of three or more steps, matching the doorway trim. **Done when** the rail follows the step heights and ends inside the landing without crossing a door or the walking line. [Entrances](../entrances.js)
9. **Photo mode depth of field.** On Medium and High, photo mode gets a focus point (a click or tap on the picture, the car by default) and an aperture slider; a half-resolution blur from the reversed depth texture softens what lies nearer and further than the focus, more with a wider aperture, with bright lamps blooming into discs. **Done when** a car in the foreground stays sharp while the street behind it softens, the focus follows a click on a landmark, the saved picture has the blur, driving costs nothing extra, and Low shows no aperture control. [Photo mode](../photo-mode.js)
10. **Neighborhood photo journal.** Offer up to three named, reachable subjects in the current area, such as a station, park entrance or shop. At the shutter press check distance, framing and visibility, then save a small postcard with the place and street when known. **Done when** a correctly framed shot survives a reload, looking away or through a wall earns nothing, and revisiting a place updates its postcard without duplicating the entry. [Photo Mode](../photo-mode.js) · [Landmark placement](../sign-layout.js)
11. **Garage handling tests.** Give the selected car and installed upgrades a dry reference lane with a 50-to-0 km/h braking test and a short timed slalom. Record stopping distance, slalom time and cone contacts against car and upgrade setup. **Done when** the driver can repeat the same start, compare stock and upgraded brakes side by side, and see separate results for two cars. The current closed track uses the stock sedan. Supporting selected cars and garage tuning in the test is part of this item. [Car catalog](../car-catalog.js) · [Garage](../garage.js) · [Test track](../drive-track.js)
12. **Shopfront taxi destinations.** Offer a named shop as a drop-off when its signed entrance has a reachable stopping place along the taxi route. **Done when** the ride card names the shop, the goal leads to its curb, and areas without an eligible shop still offer ordinary fares.
13. **Park and streetside ambience.** Start with one daytime bird ambience near a mapped park edge. Let it fade with distance so the existing traffic audio takes over naturally. **Done when** a driver can hear the transition in both directions, the driving-sound mute silences it, and an area with no mapped park stays quiet between traffic sounds. [Driving audio](../driving-audio.js)
14. **Curbside delivery bonus.** Offer optional precision parking at a delivery destination with a verified clear bay. **Done when** an ordinary handoff still pays its usual fare, and a well-parked drop-off adds the bonus exactly once.
15. **Route surface preview.** Show the approximate distance on known gravel and cobbles on the delivery offer or pickup card. **Done when** a mixed route reports only the tagged portions it actually traverses, partial first and last streets count correctly, and routes with no known rough surface have no extra callout.
16. **Driver passport.** Put a three-stamp passport in the City panel. Each stamp records where the player earned it. Show the next stamp on return and update it on the activity’s results screen. Alongside it, show the savings still needed for the next car the player wants and the deliveries remaining until taxi work opens. Keep the existing delivery levels and payouts. The first edition uses activities already playable.

   | Stamp | How to earn it | What the driver gets |
   | --- | --- | --- |
   | First outing | Deliver a parcel, park in a marked bay, or finish a solo sprint. | A dated stamp with the place name and a choice of skill goals. |
   | Skilled driver | Earn three stars on a delivery, earn three stars for parking, or beat a saved solo sprint time. | A second stamp showing the achievement and a prompt to try another area. |
   | Further afield | Finish any of those activities in a second map area. | A stamp naming both places and an exclusive garage paint the player can equip immediately. |

   **Done when** a new driver can find their first goal, a returning driver sees their next one, and a driver can finish the passport in areas without a marked parking bay. Credit milestones an existing save can verify. Stamps and paint survive reloads, and replaying a result grants each reward once. [City panel](../city-panel.js) · [Player progress](../player-progress.js) · [Garage](../garage.js)

## Model and asset plan

| Release | Reuse | Prepare for the first release |
| --- | --- | --- |
| Buses in the traffic | The traffic cars, the bus's bodies, the oncoming lane | No new art: rules in the bus and traffic steps. |
| Church fronts | The wall atlas and facade shader, `isChurch` and the towers | A church column in the wall atlas (arched windows, rose window, belfry louvres) and a clock face. |
| Wall-mounted air conditioners | Nearby facade parts, window bays and regional styles | A shallow housing with a fan grille, brackets and a short conduit. |
| Overhead wires | Rail lines and the tram and train models | Poles, brackets and wires along a line, a platform canopy. |
| Petrol stations | Street furniture placement and night lighting | A canopy, a pump and a price board. |
| Raindrop ripples | Puddle mask and reflected image | Animate local distortions in the existing reflection pass. |
| Windblown leaves | Tree positions, leaf season, wind and kerb edges | Small clusters of curled leaves in autumn colours. |
| Entrance handrails | Entrance steps and facade instances | Slim metal posts and a sloping top rail. |
| Photo depth of field | Photo mode, the post-processing chain and the depth texture | One half-resolution blur by depth and the focus and aperture controls. |
| Photo journal | Existing landmark geometry and camera | A postcard thumbnail generated from the player's photo, plus a collection view. |
| Handling tests | Catalog cars, cones made from simple geometry, garage tuning | A cone layout, braking lines and start/finish gates. One set serves every car. |
| Shopfront taxi destinations | Shop signs, taxi route selection and fare card | A name and curb target for each eligible signed entrance. |
| Delivery parking bonus | Existing marked bay and delivery receipt | A bonus line in the receipt. |
| Park ambience | Mapped park boundaries and the driving audio mixer | One synthesized daytime bird layer with distance-based volume. |
| Route surface preview | Surface profiles and the delivery route geometry | One short text line in the existing job panel. |
| Driver passport | City panel, activity results, player save and garage paint system | One reusable stamp design with three captions and one new paint swatch. |

**Art priority.** The first releases can use the existing vehicle and pedestrian models. Use the player's own photos for the journal postcards. Keep any new external 3D asset's source and licence with the existing credits. [Model credits](../models/README.md)

**AI model choice.** These activities can run locally with game rules, map tags and geometry. For implementation assistance, GPT-6.2 Sol is a reasonable default for UI, procedural props and tests. Reserve GPT-6.2 Astra for a focused review if parking reachability, wet-surface physics or wallet consistency proves difficult. These are development-tool suggestions. The game can ship each item without an AI service.

Precision parking is complete in the [v0.58.0 changelog](../CHANGELOG.md#0580--2026-12-04).

Road surfaces are complete in the [v0.59.0 changelog](../CHANGELOG.md#0590--2026-12-04).

Taxi shifts and passenger satisfaction are complete in the [v0.62.0 changelog](../CHANGELOG.md#0620--2026-12-04).

Recognizable shopfronts are complete in the [v0.65.0 changelog](../CHANGELOG.md#0650--2026-12-04).

Taxi ride history is complete in the [v0.72.0 changelog](../CHANGELOG.md#0720--2026-12-05).

Far shadows are complete in the [v0.104.0 changelog](../CHANGELOG.md#01040--2026-12-11).

Small-scale ambient occlusion is complete in the [v0.105.0 changelog](../CHANGELOG.md#01050--2026-12-11).

Facade depth is complete in the [v0.106.0 changelog](../CHANGELOG.md#01060--2026-12-11).

Traffic signs and road markings are complete in the [v0.107.0 changelog](../CHANGELOG.md#01070--2026-12-11).

Traffic that minds the signs is complete in the [v0.111.0 changelog](../CHANGELOG.md#01110--2026-12-12).

Zebra crossings are complete in the [v0.112.0 changelog](../CHANGELOG.md#01120--2026-12-12).

Buses keep the street rules is complete in the [v0.113.0 changelog](../CHANGELOG.md#01130--2026-12-13).

More photo surfaces are complete in the [v0.108.0 changelog](../CHANGELOG.md#01080--2026-12-11).

Facade weathering is complete in the [v0.109.0 changelog](../CHANGELOG.md#01090--2026-12-11).

Hedges, shrubs, flower beds and entrance steps are complete in the [v0.116.0 changelog](../CHANGELOG.md#01160--2026-12-14).

Gutters and downpipes are complete in the [v0.117.0 changelog](../CHANGELOG.md#01170--2026-12-14).

Street tree pits are complete in the [v0.118.0 changelog](../CHANGELOG.md#01180--2026-12-14).
