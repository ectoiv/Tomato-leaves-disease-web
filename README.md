# Lá Lành

Lá Lành là bản demo tiếng Việt phân loại tình trạng lá cà chua từ ảnh hoặc camera.

[Mở website trên GitHub Pages](https://ectoiv.github.io/Tomato-leaves-disease-web/)

- **Tải ảnh.** Chọn hoặc kéo thả một ảnh JPG, PNG hay WebP tối đa 10 MB, rồi nhấn **Nhận diện ảnh**. Bạn cũng có thể thử ba ảnh mẫu.
- **Camera trực tiếp.** Nhấn **Bật camera**, cấp quyền truy cập và đưa một lá vào giữa khung vuông. Kết quả cập nhật tự động. Nhấn **Đổi camera** khi thiết bị có nhiều camera hoặc **Dừng camera** khi dùng xong. Camera cũng dừng khi bạn chuyển chế độ hoặc rời tab. Để dùng camera, mở website bằng HTTPS hoặc chạy qua `localhost`.

MobileNetV2 v1.2 phân loại 10 nhóm, gồm lá khỏe, các bệnh và dấu hiệu nhện đỏ. Website hiển thị hai nhóm có điểm dự đoán cao nhất cùng phần trăm của từng nhóm. Website tải tệp ONNX khoảng 9,25 MB khi nhận diện lần đầu, rồi xử lý ảnh và khung hình camera trên thiết bị. Mô hình vẫn có thể đưa ra dự đoán khi khung hình không chứa lá. Kết quả chỉ có tính tham khảo.

## Chạy trên máy

Cần Node.js 22.12 trở lên và trình duyệt hỗ trợ WebAssembly và Web Worker.

```sh
npm ci
npm run dev
```

Mở địa chỉ `Local` mà Vite in ra. Dùng `npm run build` để tạo bản tĩnh trong `dist/`, sau đó dùng `npm run preview` để kiểm tra bản build.

## Cập nhật mô hình và triển khai

Cập nhật tệp ONNX và `metadata.json` cùng nhau trong [`public/model/`](public/model/). Metadata ghi thứ tự nhãn, kích thước đầu vào, kích thước vùng ảnh được phân tích, giá trị chuẩn hóa và mã kiểm tra SHA-256. Bản build xác minh tệp ONNX khớp với metadata. Nếu đổi nhóm phân loại, cập nhật tên tiếng Việt trong `src/main.js` và danh sách nhóm trong `index.html`. Có thể xuất bản ONNX thử nghiệm từ checkpoint YOLOv8m cũ bằng `scripts/export_model.py`, với thư mục đích mặc định `.tooling/yolov8-export/`.

Đặt nguồn xuất bản tại **Settings → Pages → GitHub Actions**. Workflow [Deploy to GitHub Pages](.github/workflows/pages.yml) kiểm tra mô hình đã đóng gói, build website và triển khai mỗi khi đẩy thay đổi lên `main`. Có thể chạy lại workflow bằng nút **Run workflow** trong tab **Actions**.

## Nguồn và giấy phép

- Bản ONNX được xuất từ [MobileNetV2 v1.2 của neghani](https://huggingface.co/neghani/plantvillage-mobilenetv2/tree/60dd1204ed0c429501f51a77f4c82baecba4c6c0) theo [Apache 2.0](public/licenses/mobilenetv2-apache-2.0.txt). Xem [thông tin nguồn và chuyển đổi](public/licenses/mobilenetv2-notice.txt).
- Mã nguồn website và checkpoint YOLOv8m lưu trữ từ [dự án ban đầu](https://github.com/ectoiv/Tomato-leaves-disease) dùng giấy phép [AGPL-3.0](LICENSE).
- Các ảnh mẫu gốc từ [PlantVillage](https://huggingface.co/datasets/mohanty/PlantVillage), Sharada P. Mohanty, David P. Hughes và Marcel Salathé, theo [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Xem ảnh gốc [lá khỏe](https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/master/raw/color/Tomato___healthy/000146ff-92a4-4db6-90ad-8fce2ae4fddd___GH_HL%20Leaf%20259.1.JPG), [cháy lá sớm](https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/master/raw/color/Tomato___Early_blight/0012b9d2-2130-4a06-a834-b1f3af34f57e___RS_Erly.B%208389.JPG) và [xoăn vàng lá](https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/master/raw/color/Tomato___Tomato_Yellow_Leaf_Curl_Virus/00139ae8-d881-4edb-925f-46584b0bd68c___YLCV_NREC%202944.JPG).
- [Ảnh minh họa](src/assets/tomato-leaves.webp) được tạo bằng công cụ ImageGen tích hợp. Logo biểu tượng và các icon lấy từ Lucide. Giấy phép của ONNX Runtime, Lucide, Be Vietnam Pro và Fraunces nằm trong [`public/licenses/`](public/licenses/).

<details>
<summary>Mô tả gửi cho ImageGen</summary>

> Photorealistic botanical editorial cover photo for a Vietnamese tomato-leaf recognition student project. Landscape 3:2 crop. A sharply focused cluster of distinctive serrated, pinnate tomato leaflets fills the central and right half of the image, lit by clear soft greenhouse daylight, detailed mint and deep forest green veins and natural edges. A few unripe and ripe cherry tomatoes, subordinate and partially visible near the lower right, help identify the plant. Dense dark green foliage in the background with subtle lens blur, natural shallow depth of field and no visual noise. Use varied rich greens with natural leaf texture, soft shadows, fresh and quietly elegant. Keep the main leaf fully visible in the middle of the crop. Real macro photography, no graphic overlays, no labels, no text, no logos or watermark.

</details>
