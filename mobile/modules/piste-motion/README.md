# Boot Sensor • iOS

A short bench test of headphone motion, available from You → Settings → Boot Sensor. Requires a signed native build and a physical iPhone. The test uses one Core Motion stream. It does not select a bud or infer two independent skis.

## Build
From mobile/ on a Mac with Xcode, install the project's dependencies, then run:

```sh
npx expo prebuild --platform ios
npx expo run:ios --device --configuration Release
```

Select the signing team in Xcode if prompted. Expo Go and web builds cannot load the module.

## Test at home

1. Connect AirPods, wear them, start the test, allow motion access and wait 10 seconds. Confirm the sample count advances. Record the source.
2. Tap Mark removal from ear, take the bud out and gently rotate it. Check that the axes respond and the source stays on that bud. Try keeping the other bud in the closed case. Set neutral with the sensor still.
3. Lock the phone for 30 seconds, move the bud periodically, unlock and return. Check the delivery gap, sensor gap and source changes. Repeat with Automatic Ear Detection disabled, then restore your preference.
4. Tap Stop & save and share the CSV before dismissing. Files are temporary and stay on the device unless shared. No fake background audio or extra background entitlement is used.

Run `node analyze.mjs path/to/test.csv` here to compare phases. Times and gaps are in seconds. Sensor timestamps and delivery times have different origins. A long delivery gap with continuous sensor timestamps suggests buffering. A gap in both suggests unavailable samples. Background transitions include ordinary app switches. The CSV phase is based on notification time, so boundary callbacks may differ from the live count, which also checks UIApplication state. A source change invalidates calibration. An uninterrupted stream does not establish ski edge accuracy.

Run `node --test analyze.test.mjs` for synthetic checks.
