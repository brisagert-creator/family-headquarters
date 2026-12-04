# Google Cast: requirements and limitations

Family HQ reuses Google hardware through Google's own supported extension point, the Cast Web Receiver. It does not bypass Google services and is not independent of them.

## What Google requires
- **A Cast application ID**, registered in the Google Cast SDK Developer Console under a Google account. The console has charged a one-time registration fee; check the console for the current terms (not re-verified for this document).
- **HTTPS receiver URL.** The Hub loads the receiver page from the URL registered with the app ID. This project uses GitHub Pages.
- **Development vs published.** An unpublished receiver only launches on devices whose serial numbers are registered in the console (and after the device restarts). Publishing makes it launchable on any Cast device but requires Google's review. This project has only been run as an unpublished development receiver.
- **Google's infrastructure at launch.** The Hub resolves the app ID through Google before loading the page. Without internet access the Hub cannot launch the receiver, even though household data stays local.
- **Google's receiver framework** (`cast_receiver_framework.js`) is loaded from Google's CDN by the receiver page.

## What Cast allows (observed on a Nest Hub Max, 2026-12-02/03)
- A custom receiver runs as a full web page at 1280x800 (Nest Hub Max). Touch works after setting `touchScreenOptimizedApp` and hiding the framework's `<touch-controls>` overlay.
- Web Audio plays without a user gesture on the Hub.
- Custom namespace messages work in both directions, up to Cast's message size limit (Family HQ keeps payloads under 60 kB).
- One app at a time: launching Family HQ replaces whatever the Hub shows, and another sender can replace Family HQ.
- The Hub can drop the receiver on its own (observed overnight; cause unknown). Family HQ's *Keep on this display* option relaunches it when the Hub is idle.

## What this means
- Family HQ gives an existing Nest Hub a new, local, privacy-respecting purpose, but it depends on Google keeping the Cast receiver platform available and on the owner's console registration.
- Not tested: the original Nest Hub (1024x600), Chromecast with TV, third-party Cast displays, and a published receiver.
