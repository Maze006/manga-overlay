# Third-party files

| File | Source | License |
|---|---|---|
| `extension/models/ppocr-rec-v6-small-manga.onnx` | [fumetodev/PP-OCRv6_small_rec_manga](https://huggingface.co/fumetodev/PP-OCRv6_small_rec_manga), based on PaddlePaddle PP-OCRv6_small_rec | [Apache-2.0](licenses/Apache-2.0.txt) |
| `extension/models/ppocrv6_dict.txt` | [PaddlePaddle/PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) | [Apache-2.0](licenses/Apache-2.0.txt) |
| `extension/models/ppocr-rec-v5-mobile-korean.onnx` | [PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx](https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx) (`inference.onnx`, renamed) | [Apache-2.0](licenses/Apache-2.0.txt) |
| `extension/models/ppocrv5_korean_dict.txt` | the character list inside `inference.yml` of the same model, saved one per line | [Apache-2.0](licenses/Apache-2.0.txt) |
| `extension/lib/ort*` | [onnxruntime-web 1.31.1](https://github.com/microsoft/onnxruntime) | [MIT](licenses/onnxruntime-MIT.txt) |

The contents of these files are unmodified, apart from the Korean list being taken out of its settings file.
