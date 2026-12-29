// Case studies for the hardware, embedded, VLSI and ML projects (web apps keep short cards).
// Facts come only from lib/projects.js, the repos and Aadvik. Anything not verified is a
// [CONFIRM: ...] placeholder, rendered as a dashed tag on the site, for Aadvik to fill or remove.
// Order here is the prev/next order inside the case-study panel.

export const CASE_STUDIES = {
  microvibe: {
    problem:
      'Rotating machines change the way they vibrate before they fail. The question for one hackathon weekend: can a $30 starter kit hear that change?',
    part: 'Solo build at Hackachusetts 2026: the wiring, the ESP32-S3 firmware and the Python dashboard.',
    decisions: [
      'A speaker wired up as the vibration sensor, sampled by the ESP32-S3 at 1 kHz.',
      'Learn a healthy baseline first and compare against it, instead of hand-tuned thresholds.',
      'Track the motor speed line with an FFT, so faults show up as changes in the spectrum.',
      'A kill switch on the dashboard, so the rig can be stopped from the same screen.',
    ],
    result: 'The dashboard flags brake drag and rotor imbalance on the test rig. [CONFIRM: MicroVibe details differ between the site and the résumé (piezo, tilt switch, photoresistor tachometer, thermistor). Which is right?]',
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
    result: 'About six months of battery life with sleep modes. [CONFIRM: battery type and capacity]',
  },
  digit: {
    problem: 'Run neural-network inference on an FPGA instead of a CPU, end to end, on real hardware.',
    part: 'Team project. [CONFIRM: your part of the team project]',
    decisions: [
      'Train a fully connected network in Python, then export the weights for the board.',
      'Tile the matrix multiplication on the FPGA through OpenCL.',
      'Drive the FPGA from the ARM Cortex-A9 on the DE1-SoC.',
      'Validate with hardware-in-the-loop testing against the Python model.',
    ],
    result: 'Inference running on the DE1-SoC. [CONFIRM: accuracy or speed-up, if you have a number]',
  },
  noc: {
    problem: 'Take a 3×3 mesh network-on-chip from RTL to layout, and make sure packets cannot deadlock on the way.',
    part: 'VLSI coursework. [CONFIRM: individual or team project]',
    decisions: [
      'Synthesis in Synopsys Design Compiler.',
      'Place-and-route in Cadence Innovus.',
      'Mixed-level simulation: post-synthesis netlists running next to RTL tiles, to check routing behaviour after synthesis.',
    ],
    result: 'Routing stayed deadlock-free in mixed-level simulation. [CONFIRM: area or timing numbers, if any]',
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
    result: '1-bit and 4-bit layouts checked with DRC and LVS in lab. [CONFIRM: area or delay numbers, if any]',
  },
  foolingai: {
    problem: 'How fragile is a brain-computer interface? Can tiny, deliberate changes to an EEG trial fool its classifier?',
    part: 'ECE 547 team project. [CONFIRM: team lead]',
    decisions: [
      'Attack an FBCSP + SVM motor-imagery classifier.',
      'Gradient-targeted perturbations, compared against random noise.',
      'Keep every perturbation above the 20 dB imperceptibility line.',
    ],
    result: 'Changing just two of 1,001 samples pushed misclassification to 21.6%, and targeted attacks beat random noise by up to 10.8×.',
  },
}

export const CASE_ORDER = ['microvibe', 'tinytemp', 'digit', 'noc', 'accumulator', 'foolingai']

// The five projects that stand as pit stops on the road (in order along the coast).
export const PIT_IDS = ['microvibe', 'tinytemp', 'digit', 'noc', 'foolingai']

export function hasCase(id) {
  return Boolean(CASE_STUDIES[id])
}

// Open a case study from anywhere (HTML button or a 3D sign). x/y = where the click happened,
// so the circle wipe grows from there.
export function openCase(id, x, y) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('nrl-open-case', { detail: { id, x, y } }))
}
