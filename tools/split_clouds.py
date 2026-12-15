import bpy, numpy as np, os

ROOT = r"E:\IDM\beyond-the-blue-wallpaper\artwork"
SRC = os.path.join(ROOT, "august.png")

def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

def movavg(a, r, axis):
    k = 2 * r + 1
    pads = [(r, r) if i == axis else (0, 0) for i in range(a.ndim)]
    p = np.pad(a, pads, mode='edge')
    c = np.cumsum(p, axis=axis)
    z = list(c.shape); z[axis] = 1
    c = np.concatenate([np.zeros(z, dtype=c.dtype), c], axis=axis)
    n = c.shape[axis]
    hi = np.take(c, np.arange(k, n), axis=axis)
    lo = np.take(c, np.arange(0, n - k), axis=axis)
    return (hi - lo) / k

def boxblur(a, r=2):
    return movavg(movavg(a, r, 0), r, 1)

img = bpy.data.images.load(SRC)
w, h = img.size
px = np.empty(w * h * 4, dtype=np.float32)
img.pixels.foreach_get(px)
px = px.reshape(h, w, 4)[::-1].copy()
r, g, b = px[..., 0], px[..., 1], px[..., 2]
mx = np.maximum(np.maximum(r, g), b)
mn = np.minimum(np.minimum(r, g), b)
sat = (mx - mn) / np.maximum(mx, 1e-4)

alpha = (1.0 - smoothstep(0.20, 0.52, sat)) * smoothstep(0.45, 0.65, mx)
alpha = np.clip(boxblur(alpha, 2), 0.0, 1.0)

mask_sky = sat > 0.60
sky_rows = np.zeros((h, 3), dtype=np.float32)
valid = np.zeros(h, dtype=bool)
for y in range(h):
    m = mask_sky[y]
    if m.any():
        sky_rows[y] = px[y][m][:, :3].mean(axis=0)
        valid[y] = True
idx = np.where(valid)[0]
for y in range(h):
    if not valid[y]:
        sky_rows[y] = sky_rows[idx[np.argmin(np.abs(idx - y))]]
smooth_rows = movavg(sky_rows, 15, 0)

base = px[..., :3] * (1.0 - alpha[..., None]) + smooth_rows[:, None, :] * alpha[..., None]

def save(arr, path, has_alpha):
    hh, ww = arr.shape[0], arr.shape[1]
    out = bpy.data.images.new(os.path.basename(path), width=ww, height=hh, alpha=has_alpha)
    buf = np.ones((hh, ww, 4), dtype=np.float32)
    buf[..., :3] = arr[..., :3]
    if has_alpha:
        buf[..., 3] = arr[..., 3]
    out.pixels.foreach_set(buf[::-1].reshape(-1))
    out.file_format = 'PNG'
    out.filepath_raw = path
    out.save()
    print('SAVED', path)

save(np.dstack([base, np.ones((h, w), dtype=np.float32)]), os.path.join(ROOT, 'august-base.png'), False)
save(np.dstack([px[..., :3], alpha]), os.path.join(ROOT, 'august-clouds.png'), True)
print('DONE')
