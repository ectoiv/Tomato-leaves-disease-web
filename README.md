# Lá Lành

Lá Lành là bản demo tiếng Việt phân loại tình trạng lá cà chua từ ảnh hoặc camera.

[Mở website trên GitHub Pages](https://ectoiv.github.io/Tomato-leaves-disease-web/)

- **Tải ảnh.** Chọn hoặc kéo thả một ảnh JPG, PNG hay WebP tối đa 10 MB, rồi nhấn **Nhận diện ảnh**. Bạn cũng có thể thử ba ảnh mẫu.
- **Camera trực tiếp.** Nhấn **Bật camera**, cấp quyền truy cập và đưa một lá vào giữa khung vuông. Kết quả cập nhật tự động. Nhấn **Đổi camera** khi thiết bị có nhiều camera hoặc **Dừng camera** khi dùng xong. Camera cũng dừng khi bạn chuyển chế độ hoặc rời tab. Để dùng camera, mở website bằng HTTPS hoặc chạy qua `localhost`.

Mô hình YOLOv8m trong `best.pt` phân loại 10 nhóm, gồm lá khỏe, các bệnh và dấu hiệu nhện đỏ. Công cụ xuất giữ các trọng số đã huấn luyện, đọc thứ tự nhãn và cấu hình ảnh từ checkpoint, rồi đối chiếu đầu ra ONNX với PyTorch trên ba ảnh mẫu. Website tải ONNX khi nhận diện lần đầu và xử lý cả ảnh tải lên lẫn khung hình camera trên thiết bị. Mô hình có thể dự đoán một trong 10 nhóm ngay cả khi khung hình không chứa lá. Kết quả chỉ có tính tham khảo.

## Chạy trên máy

Cần Node.js 22.12 trở lên và Python 3.11. Có thể dùng Python trong môi trường ảo. PyTorch được dùng khi xuất mô hình, còn website chỉ cần trình duyệt có WebAssembly và Web Worker.

```sh
python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.8.0 torchvision==0.23.0
python -m pip install -r requirements-export.txt
python scripts/export_model.py
npm ci
npm run dev
```

Mở địa chỉ `Local` mà Vite in ra. Dùng `npm run build` để tạo bản tĩnh trong `dist/`, sau đó dùng `npm run preview` để kiểm tra bản build.

## Cập nhật mô hình và triển khai

Thay `best.pt` bằng checkpoint phân loại Ultralytics mà bạn tin cậy, sau đó chạy `python scripts/export_model.py`. Mô hình và metadata dùng trên web được tạo trong `public/model/`. Nếu thay đổi các nhóm phân loại, cập nhật bảng tên tiếng Việt và danh sách nhóm trong giao diện tại `src/main.js` và `index.html`.

Đặt nguồn xuất bản tại **Settings → Pages → GitHub Actions**. Workflow [Deploy to GitHub Pages](.github/workflows/pages.yml) sẽ xuất và kiểm tra mô hình, build website, rồi triển khai mỗi khi đẩy thay đổi lên `main`. Có thể chạy lại workflow bằng nút **Run workflow** trong tab **Actions**.

## Nguồn và giấy phép

- Mô hình từ dự án [Tomato-leaves-disease](https://github.com/ectoiv/Tomato-leaves-disease). Checkpoint ghi giấy phép [AGPL-3.0](LICENSE). Mã nguồn của bản demo cũng dùng giấy phép này.
- Các ảnh mẫu gốc từ [PlantVillage](https://huggingface.co/datasets/mohanty/PlantVillage), Sharada P. Mohanty, David P. Hughes và Marcel Salathé, theo [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Xem ảnh gốc [lá khỏe](https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/master/raw/color/Tomato___healthy/000146ff-92a4-4db6-90ad-8fce2ae4fddd___GH_HL%20Leaf%20259.1.JPG), [cháy lá sớm](https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/master/raw/color/Tomato___Early_blight/0012b9d2-2130-4a06-a834-b1f3af34f57e___RS_Erly.B%208389.JPG) và [xoăn vàng lá](https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/master/raw/color/Tomato___Tomato_Yellow_Leaf_Curl_Virus/00139ae8-d881-4edb-925f-46584b0bd68c___YLCV_NREC%202944.JPG).
- [Ảnh minh họa](src/assets/tomato-leaves.webp) được tạo bằng công cụ ImageGen tích hợp. Logo biểu tượng và các icon lấy từ Lucide. Giấy phép của ONNX Runtime, Lucide, Be Vietnam Pro và Fraunces nằm trong [`public/licenses/`](public/licenses/).

<details>
<summary>Mô tả gửi cho ImageGen</summary>

> Photorealistic botanical editorial cover photo for a Vietnamese tomato-leaf recognition student project. Landscape 3:2 crop. A sharply focused cluster of distinctive serrated, pinnate tomato leaflets fills the central and right half of the image, lit by clear soft greenhouse daylight, detailed mint and deep forest green veins and natural edges. A few unripe and ripe cherry tomatoes, subordinate and partially visible near the lower right, help identify the plant. Dense dark green foliage in the background with subtle lens blur, natural shallow depth of field and no visual noise. Use varied rich greens with natural leaf texture, soft shadows, fresh and quietly elegant. Keep the main leaf fully visible in the middle of the crop. Real macro photography, no graphic overlays, no labels, no text, no logos or watermark.

</details>
