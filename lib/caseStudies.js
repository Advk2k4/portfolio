// Case studies for the hardware, embedded, VLSI and ML projects (web apps keep short cards).
// Facts come only from lib/projects.js, the repos and Aadvik. Nothing unverified is rendered:
// open questions go to Aadvik, never onto the page. Order here is the prev/next order in the panel.

export const CASE_STUDIES = {
  microvibe: {
    problem:
      'Rotating machines change the way they vibrate before they fail. The question for a 12-hour Saturday hackathon: can a $30 starter kit hear that change?',
    part: 'Solo build at Hackachusetts 2026, a 12-hour Saturday hackathon: the wiring, the ESP32-S3 firmware and the Python dashboard.',
    decisions: [
      'A speaker wired up as the vibration sensor, sampled by the ESP32-S3 at 1 kHz.',
      'Learn a healthy baseline first and compare against it, instead of hand-tuned thresholds.',
      'Track the motor speed line with an FFT, so faults show up as changes in the spectrum.',
      'A kill switch on the dashboard, so the rig can be stopped from the same screen.',
    ],
    result:
      'The dashboard flags brake drag and rotor imbalance on the test rig. Honest limits: the speaker is uncalibrated, so readings are raw ADC counts, not g; both faults were applied by hand; and the tachometer and servo brake are in the code but were not wired in time.',
  },
  tinytemp: {
    problem: 'A thermometer that runs for months on a battery, on a board designed from scratch.',
    part: 'Schematic and PCB in KiCad, and the firmware in embedded C with AVR-GCC.',
    decisions: [
      'An ATtiny85: small, cheap and frugal enough to sleep most of the time.',
      'A TMP36 analog sensor read by the ATtiny85, and an SSD1306 OLED for the reading.',
      'Sleep modes between readings to stretch the battery.',
      'An LED that warns on overheat, so the alert does not depend on the screen.',
    ],
    result: 'About six months of battery life with sleep modes.',
  },
  digit: {
    problem: 'Run neural-network inference on an FPGA instead of a CPU, end to end, on real hardware.',
    part: 'Team project.',
    decisions: [
      'Train a fully connected network in Python, then export the weights for the board.',
      'Tile the matrix multiplication on the FPGA through OpenCL.',
      'Drive the FPGA from the ARM Cortex-A9 on the DE1-SoC.',
      'Validate with hardware-in-the-loop testing against the Python model.',
    ],
    result: 'Inference running end to end on the DE1-SoC.',
  },
  noc: {
    problem: 'Take a 3×3 mesh network-on-chip from RTL to layout, and make sure packets cannot deadlock on the way.',
    part: 'VLSI coursework.',
    decisions: [
      'Synthesis in Synopsys Design Compiler.',
      'Place-and-route in Cadence Innovus.',
      'Mixed-level simulation: post-synthesis netlists running next to RTL tiles, to check routing behaviour after synthesis.',
    ],
    result: 'Routing stayed deadlock-free in mixed-level simulation.',
  },
  accumulator: {
    problem: 'Build an accumulator one transistor at a time, and see what layout does to it.',
    part: 'ECE 558 coursework and lab work in Cadence Virtuoso.',
    decisions: [
      'Start with a 1-bit cell, then grow it into a 4-bit ripple-carry accumulator.',
      '45 nm CMOS, drawn by hand in Virtuoso.',
      'Check every layout with DRC and LVS.',
      'Along the way: FinFET device behaviour and CMOS timing trade-offs.',
    ],
    result: '1-bit and 4-bit layouts checked with DRC and LVS in lab.',
  },
  foolingai: {
    problem: 'How fragile is a brain-computer interface? Can tiny, deliberate changes to an EEG trial fool its classifier?',
    part: 'ECE 547 team project, which I led.',
    decisions: [
      'Attack an FBCSP + SVM motor-imagery classifier.',
      'Gradient-targeted perturbations, compared against random noise.',
      'Keep every perturbation above the 20 dB imperceptibility line.',
    ],
    result: 'Changing just two of 1,001 samples pushed misclassification to 21.6%, and targeted attacks beat random noise by up to 10.8×.',
  },
}

export const CASE_ORDER = ['microvibe', 'tinytemp', 'digit', 'noc', 'accumulator', 'foolingai']

export function hasCase(id) {
  return Boolean(CASE_STUDIES[id])
}

// Open a case study from anywhere. x/y = where the click happened,
// so the circle wipe grows from there.
export function openCase(id, x, y) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('nrl-open-case', { detail: { id, x, y } }))
}
