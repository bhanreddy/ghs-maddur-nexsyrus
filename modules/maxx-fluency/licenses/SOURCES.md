# Native third-party licenses

Sherpa-ONNX 2.0.1 runtime: Apache-2.0, copied from the tagged upstream LICENSE.
https://github.com/k2-fsa/sherpa-onnx/blob/v2.0.1/LICENSE

ONNX Runtime: MIT, copied from the upstream 1.28.2 LICENSE. The iOS publisher manifest declares 1.28.2. The Android AAR bundles its own native runtime; its full transitive notice inventory still needs release review.
https://github.com/microsoft/onnxruntime/blob/v1.28.2/LICENSE

The selected English model archive contains an Apache-2.0 declaration in README.md, preserved alongside the bundled model. Its upstream model card is recorded in englishModelEvidence.json. Neither the runtime license nor the model license establishes child-speech accuracy or pronunciation calibration.

These files are bundled as application resources. They do not certify that every transitive binary notice has been inventoried. Complete that review before distributing a production build.
