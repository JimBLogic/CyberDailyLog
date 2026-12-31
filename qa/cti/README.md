# CTI proof protocol: predecessor-reader regression

[Español](README.es.md) · [Content commitment](../../dashboard/docs/CTI_CONTENT_PROOF.md)

This optional, isolated test exercises the compiled current Worker and a separately built, pinned v76 Worker. Use the v76 source commit `ef93958e344865af68a2cdd0d287dd0f635f596a` (dashboard mirror of Sites `e7ffd2bcdef58dffd5937f361c63441f6b7faafe`), locked Node dependencies and a pristine local `dashboard/dist/server`. Build the current dashboard separately. Never use a production origin or production storage.

From the repository root, with the current dashboard already built:

```bash
CDL_QA_PREVIOUS_SERVER=/absolute/path/to/v76/dashboard/dist/server \
  bash dashboard/scripts/sites-env.sh -- node --test ../qa/cti/rollback-v76-workerd.test.mjs
```

The fixture uses synthetic source responses and isolated R2 instances; it runs after 05:00 Madrid so the current Worker can create a synthetic daily close. It checks the v76 reader with and without a promoted derived checkpoint. Both must keep the original core archive, mark longitudinal continuity incomplete with expected evidence missing, and make no upstream requests or storage mutations during readback. Counts already in a retained checkpoint are not newly verified v2 content. The new reader is tested separately by `dashboard/tests/native-stage-workerd.test.mjs`. No automatic rollback or real scheduled closure is exercised.
