# Article display ad preparation

Publisher: ca-pub-7796936600916162  
Unit: TechMintAI_Article_Display  
Slot: 5368220518  
Format: auto, full-width responsive

One proposed placement follows the main editorial sections of each article, before any supplemental resources or sources. No ad placement on the password tool, calculator pages, or navigation. Existing ownership meta tag and ads.txt remain unchanged.

Serving is locked OFF in src/ads.ts. An isolated initializer in src/ads-runtime.mjs is prepared and tested with simulated DOM objects but is not imported into any page. No ad requests are enabled. The shared layout no longer loads the ad script directly. Do not change the lock or production flags merely because the unit exists or ads.txt is authorized.

Before activation:
1. Confirm site status Ready in the publisher dashboard.
2. Confirm hosting terms permit commercial use.
3. Verify the published Google-certified CMP works on the actual site, including applicable consent choices, withdrawal, and the documented ad-request lifecycle. Analytics consent is not advertising consent.
4. Update the privacy policy and advertising controls to accurately describe the integrated services.
5. Connect the prepared initializer to the verified CMP adapter, including withdrawal (stop subsequent requests and follow documented reload/cleanup behavior). Do not substitute analytics consent or a fabricated CMP permission. Verify exact CSP requirements using browser evidence, without weakening the private password tool. The isolated tests check the publisher, slot, permission gating and duplicate requests; they do not certify CMP compliance or live ad delivery.
6. Test mobile and desktop layouts, declined consent, withdrawal, and no requests on private tools. Never click live ads as a test.
7. Only then release the source lock and configure the approved publisher and consent flags. Review and update the default-off regression tests as part of that separately reviewed activation.

No approval, impressions, revenue, or live consent integration is claimed by this preparation.
