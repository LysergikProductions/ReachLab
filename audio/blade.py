"""Audition the estimated clamped-blade response used in the mixed impacts."""
import numpy as np
from scipy.io.wavfile import write
from scipy.linalg import eigh

SAMPLE_RATE = 24_000
DURATION = 0.82


def modes(count=96):
    """Compute the first 11 unloaded bending modes of a tapered fork in Hz."""
    length = 1.067
    h = length / count
    mass = np.zeros((2 * count + 2, 2 * count + 2))
    stiffness = np.zeros_like(mass)
    for i in range(count):
        # Width and thickness at element midpoints, matching src/flex.js.
        u = h * (i + 0.5)
        thick = 0.044 - 0.034 * np.clip((u - length + 0.4) / 0.4, 0, 1)
        d = np.clip(u - length + 0.03, 0, 0.03)
        width = 0.102 - 2 * (0.03 - np.sqrt(0.03**2 - d**2))
        span = slice(2 * i, 2 * i + 4)
        stiffness[span, span] += (210e9 * width * thick**3 / (12 * h**3)) * np.array([
            [12, 6*h, -12, 6*h],
            [6*h, 4*h*h, -6*h, 2*h*h],
            [-12, -6*h, 12, -6*h],
            [6*h, 2*h*h, -6*h, 4*h*h],
        ])
        mass[span, span] += (7850 * width * thick * h / 420) * np.array([
            [156, 22*h, 54, -13*h],
            [22*h, 4*h*h, 13*h, -3*h*h],
            [54, 13*h, 156, -22*h],
            [-13*h, -3*h*h, -22*h, 4*h*h],
        ])
    # The heel has zero deflection and rotation.
    eigenvalues, _ = eigh(stiffness[2:, 2:], mass[2:, 2:], subset_by_index=(0, 10))
    return np.sqrt(eigenvalues) / (2 * np.pi)


def response(frequencies):
    """Apply the estimated excitation and decay for two nearly identical blades."""
    levels = [.12, .51, .77, .87, .70, .58, .42, .22, .11, .08, .05]
    decay = [.052, .093, .113, .112, .098, .10, .071, .056, .039, .027, .020]
    time = np.arange(round(DURATION * SAMPLE_RATE)) / SAMPLE_RATE
    out = np.zeros_like(time)
    for hz, level, tau in zip(frequencies, levels, decay):
        for delay, tuning, weight in [(0, 1, .55), (.0052, 1.005, .47)]:
            t = np.maximum(0, time - delay)
            out += (level * weight * np.sin(2 * np.pi * hz * tuning * t)
                    * np.exp(-t / tau) * (1 - np.exp(-t / .001)))
    return out / np.max(np.abs(out))


if __name__ == "__main__":
    frequencies = modes()
    print("Blade frequencies (Hz)", np.round(frequencies, 1))
    write("blade-ring.wav", SAMPLE_RATE, np.int16(np.round(30000 * response(frequencies))))
