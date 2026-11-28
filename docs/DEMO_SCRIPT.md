# Demo script

Three minutes, in the deployed app, no backend needed.

1. Landing (`/`, 20 s). Problem: an EVA route must survive oxygen, dose and slope limits, and standard walking-energy models assume Earth gravity and unsuited humans. Click Open planner.
2. Hub (`#/hub`, 30 s). Pick preset EVA-08 Belva Impact Rim in the sidebar. The mode, hold policy, science package and start time switch at once. Point to the checklist, hold panel and mission timeline.
3. Plan (`#/plan`, 60 s). Show the HiRISE route. Switch the mode between Efficient and Safest and watch the route change. Add a stop on the map. Read the oxygen budget, dose, walk-back margin and the verdict with its reasons.
4. EVA map (`#/eva`, 20 s). Press play to walk the plan. Telemetry here is simulated and says so.
5. FoV (`#/fov`, 20 s). Show the suit-camera view along the route from the same terrain model.
6. Comms (`#/comms`, 15 s). Link budget and pass prediction. Dummy data unless the backend is connected; say so.
7. Debrief (`#/debrief`, 15 s). Predicted versus simulated playback and the k_suit calibration. State that measured values are simulated until real telemetry exists.

Say plainly: walking cost is analytic today; the learned surrogate is built and is switched on when the trained model lands.
