"""Remove baked-in text / logos from a photo by inpainting dark (or bright) pixels inside boxes.

Usage:
  python3 scripts/clean_text.py in.jpg out.jpg "x0,y0,x1,y1[,threshold[,mode]]" ...

  threshold: pixels darker than this (0-255) are treated as text. Default 170.
  mode:      "dark" (default) for dark text, "all" to inpaint the whole box.

Used for: AI-generated room photos (they often add Japanese captions or real brand
names on candles/books) and shop photos with "01. BLUE" / "Swag" overlays.
Always check the result by eye; widen the box or raise the threshold if traces remain.
Requires: pip install opencv-python-headless
"""
import sys
import cv2
import numpy as np


def main():
    src, dst, *boxes = sys.argv[1:]
    im = cv2.imread(src)
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    mask = np.zeros(g.shape, np.uint8)
    for b in boxes:
        parts = b.split(',')
        x0, y0, x1, y1 = map(int, parts[:4])
        t = int(parts[4]) if len(parts) > 4 else 170
        mode = parts[5] if len(parts) > 5 else 'dark'
        if mode == 'all':
            mask[y0:y1, x0:x1] = 255
        else:
            m = (g[y0:y1, x0:x1] < t).astype(np.uint8) * 255
            mask[y0:y1, x0:x1] |= cv2.dilate(m, np.ones((9, 9), np.uint8))
    out = cv2.inpaint(im, mask, 9, cv2.INPAINT_TELEA)
    cv2.imwrite(dst, out, [cv2.IMWRITE_JPEG_QUALITY, 93])


if __name__ == '__main__':
    main()
