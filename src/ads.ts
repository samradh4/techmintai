// TechMintAI_Article_Display: supplied from the publisher's AdSense dashboard.
export const ARTICLE_AD = {
  client: 'ca-pub-7796936600916162',
  slot: '5368220518',
  format: 'auto',
} as const;

// Fail closed even if an old deployment environment contains enabled flags.
// This lock must remain false until AdSense approval, commercial hosting,
// Google CMP integration/withdrawal, actual privacy disclosures and browser
// CSP/ad delivery checks are complete. A future change must connect the dormant initializer in
// ads-runtime.mjs to the verified CMP-controlled request lifecycle before releasing this lock.
export const ADS_RUNTIME_READY: boolean = false;
export const articleAdsEnabled = ADS_RUNTIME_READY &&
  import.meta.env.PUBLIC_ADSENSE_APPROVED === 'true' &&
  import.meta.env.PUBLIC_ADS_CONSENT_CONFIGURED === 'true' &&
  import.meta.env.PUBLIC_ADSENSE_CLIENT_ID === ARTICLE_AD.client;
