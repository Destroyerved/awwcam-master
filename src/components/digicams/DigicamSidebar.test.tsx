import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { DigicamSidebar } from './DigicamSidebar';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { DIGICAM_REGISTRY, CCD_01_COOL, CCD_02_FLASH } from '../../digicams/registry';
import { WebGL2Renderer } from '../../rendering/WebGL2Renderer';

describe('PHASE 04 — Dedicated Digicam Sidebar System', () => {
  beforeEach(() => {
    useDigicamStore.setState({
      activeDigicamId: 'ccd-03',
      activeDigicam: DIGICAM_REGISTRY.find((c) => c.id === 'ccd-03')!,
      isDigicamSidebarOpen: true,
    });
    useFilterStore.getState().resetFilter();
  });

  it('1. Sidebar Composition: renders 320–360px sidebar overlay with DIGICAM / CAMERA COLLECTION header', () => {
    render(<DigicamSidebar />);

    const sidebar = screen.getByTestId('digicam-sidebar');
    expect(sidebar).toBeInTheDocument();
    expect(sidebar).toHaveClass('max-w-[360px]');

    // Header inspection
    expect(screen.getByRole('heading', { name: /DIGICAM/i })).toBeInTheDocument();
    expect(screen.getByText(/CAMERA COLLECTION/i)).toBeInTheDocument();
  });

  it('2. Camera Profiles: registers all 6 required profiles with marks, descriptions, and previews', () => {
    render(<DigicamSidebar />);

    const profileList = screen.getByTestId('digicam-profile-list');
    expect(profileList).toBeInTheDocument();

    const expectedProfiles = [
      { id: 'ccd-01', title: '01 — COOL CCD' },
      { id: 'ccd-02', title: '02 — DIRECT FLASH' },
      { id: 'ccd-03', title: '03 — POCKET COLOR' },
      { id: 'ccd-04', title: '04 — LOW LIGHT' },
      { id: 'ccd-05', title: '05 — SUNNY COMPACT' },
      { id: 'ccd-06', title: '06 — SNAP JPEG' },
    ];

    expectedProfiles.forEach(({ id, title }) => {
      // 1. Profile card container
      const container = screen.getByTestId(`digicam-card-container-${id}`);
      expect(container).toBeInTheDocument();

      // 2. Profile title
      expect(screen.getByText(new RegExp(title, 'i'))).toBeInTheDocument();

      // 3. Representative image preview
      expect(screen.getByTestId(`digicam-preview-${id}`)).toBeInTheDocument();
    });

    // Original Awwcam camera marks (no Sony/Canon trademarks)
    expect(screen.getByTestId('mark-cool-ccd')).toBeInTheDocument();
    expect(screen.getByTestId('mark-direct-flash')).toBeInTheDocument();
    expect(screen.getByTestId('mark-pocket-color')).toBeInTheDocument();
    expect(screen.getByTestId('mark-low-light')).toBeInTheDocument();
    expect(screen.getByTestId('mark-sunny-compact')).toBeInTheDocument();
    expect(screen.getByTestId('mark-snap-jpeg')).toBeInTheDocument();
  });

  it('3. Profile Selection: selecting COOL CCD or DIRECT FLASH updates activeDigicam immediately', () => {
    render(<DigicamSidebar />);

    // Initially CCD 03 is selected
    expect(screen.getByTestId('digicam-selected-indicator-ccd-03')).toBeInTheDocument();
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-03');

    // 1. Select COOL CCD
    const coolBtn = screen.getByTestId('digicam-card-ccd-01');
    fireEvent.click(coolBtn);

    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useDigicamStore.getState().activeDigicam.name).toBe('COOL CCD');
    expect(screen.getByTestId('digicam-selected-indicator-ccd-01')).toBeInTheDocument();

    // 2. Select DIRECT FLASH
    const flashBtn = screen.getByTestId('digicam-card-ccd-02');
    fireEvent.click(flashBtn);

    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
    expect(useDigicamStore.getState().activeDigicam.name).toBe('DIRECT FLASH');
    expect(screen.getByTestId('digicam-selected-indicator-ccd-02')).toBeInTheDocument();
  });

  it('4. Contextual Settings Area: displays Color, Sharpness, Noise, Exposure, Flash, and Date Stamp below active profile', () => {
    render(<DigicamSidebar />);

    // Select COOL CCD
    fireEvent.click(screen.getByTestId('digicam-card-ccd-01'));

    const settingsPanel = screen.getByTestId('digicam-settings-panel');
    expect(settingsPanel).toBeInTheDocument();

    // Controls
    const colorSlider = screen.getByTestId('digicam-setting-color');
    const sharpnessSlider = screen.getByTestId('digicam-setting-sharpness');
    const noiseSlider = screen.getByTestId('digicam-setting-noise');
    const exposureSlider = screen.getByTestId('digicam-setting-exposure');
    const flashSlider = screen.getByTestId('digicam-setting-flash');
    const dateStampToggle = screen.getByTestId('digicam-setting-datestamp-toggle');

    expect(colorSlider).toBeInTheDocument();
    expect(sharpnessSlider).toBeInTheDocument();
    expect(noiseSlider).toBeInTheDocument();
    expect(exposureSlider).toBeInTheDocument();
    expect(flashSlider).toBeInTheDocument();
    expect(dateStampToggle).toBeInTheDocument();

    // Modifying Color updates digicamSettings
    fireEvent.change(colorSlider, { target: { value: '1.25' } });
    expect(useDigicamStore.getState().digicamSettings.color).toBe(1.25);

    // Toggling Date Stamp updates digicamSettings
    fireEvent.click(dateStampToggle);
    expect(useDigicamStore.getState().digicamSettings.dateStamp).toBe(false);

    // Advanced section accordion
    const advancedToggle = screen.getByTestId('digicam-advanced-toggle-btn');
    expect(screen.queryByTestId('digicam-advanced-panel')).not.toBeInTheDocument();

    fireEvent.click(advancedToggle);
    expect(screen.getByTestId('digicam-advanced-panel')).toBeInTheDocument();
    expect(screen.getByTestId('digicam-setting-distortion')).toBeInTheDocument();
    expect(screen.getByTestId('digicam-setting-aberration')).toBeInTheDocument();
    expect(screen.getByTestId('digicam-setting-jpeg')).toBeInTheDocument();
  });

  it('5. State Separation: Digicam operates purely in useDigicamStore without touching activeLook, activePhotoMode, or toneAdjustments', () => {
    const filterStateBefore = useFilterStore.getState();

    // Select a digicam profile and tweak settings
    act(() => {
      useDigicamStore.getState().setActiveDigicamId('ccd-02');
      useDigicamStore.getState().setDigicamSetting('color', 1.4);
    });

    const filterStateAfter = useFilterStore.getState();

    // Active look, photo mode, and adjustments remain completely independent
    expect(filterStateAfter.activeFilterId).toBe(filterStateBefore.activeFilterId);
    expect(filterStateAfter.activePhotoModeId).toBe(filterStateBefore.activePhotoModeId);
    expect(filterStateAfter.adjustmentOverrides).toEqual(filterStateBefore.adjustmentOverrides);
  });

  it('6. Acceptance: COOL CCD and DIRECT FLASH produce distinct live shader parameters in WebGL2Renderer', () => {
    const mockGl: Record<string, ReturnType<typeof vi.fn>> = {
      createShader: vi.fn().mockReturnValue({}),
      shaderSource: vi.fn(),
      compileShader: vi.fn(),
      getShaderParameter: vi.fn().mockReturnValue(true),
      getShaderInfoLog: vi.fn().mockReturnValue(''),
      deleteShader: vi.fn(),

      createProgram: vi.fn().mockReturnValue({}),
      attachShader: vi.fn(),
      linkProgram: vi.fn(),
      getProgramParameter: vi.fn().mockReturnValue(true),
      getProgramInfoLog: vi.fn().mockReturnValue(''),
      deleteProgram: vi.fn(),
      useProgram: vi.fn(),
      getUniformLocation: vi.fn().mockImplementation((_program, name: string) => ({ name })),
      getAttribLocation: vi.fn().mockReturnValue(0),

      createVertexArray: vi.fn().mockReturnValue({}),
      bindVertexArray: vi.fn(),
      deleteVertexArray: vi.fn(),

      createBuffer: vi.fn().mockReturnValue({}),
      bindBuffer: vi.fn(),
      bufferData: vi.fn(),
      deleteBuffer: vi.fn(),
      enableVertexAttribArray: vi.fn(),
      vertexAttribPointer: vi.fn(),

      createTexture: vi.fn().mockReturnValue({}),
      bindTexture: vi.fn(),
      texParameteri: vi.fn(),
      texImage2D: vi.fn(),
      texSubImage2D: vi.fn(),
      copyTexSubImage2D: vi.fn(),
      deleteTexture: vi.fn(),
      activeTexture: vi.fn(),
      uniform1i: vi.fn(),
      uniform1f: vi.fn(),
      uniform2f: vi.fn(),
      uniform3f: vi.fn(),
      uniform3fv: vi.fn(),
      uniformMatrix3fv: vi.fn(),
      drawArrays: vi.fn(),
      viewport: vi.fn(),
    };

    const mockCanvas = document.createElement('canvas');
    vi.spyOn(mockCanvas, 'getContext').mockImplementation((type: string) => {
      if (type === 'webgl2') return mockGl as unknown as WebGL2RenderingContext;
      return null;
    });

    const renderer = new WebGL2Renderer(mockCanvas);
    const mockVideo = { readyState: 4, videoWidth: 1280, videoHeight: 720 } as unknown as HTMLVideoElement;

    // 1. Render with COOL CCD
    renderer.setDigicamProfile('ccd-01');
    renderer.render(mockVideo);

    // COOL CCD has cool white balance and 0 flash profile
    expect(mockGl.uniform3f).toHaveBeenCalledWith(
      { name: 'u_digicamWhiteBalance' },
      CCD_01_COOL.whiteBalance[0],
      CCD_01_COOL.whiteBalance[1],
      CCD_01_COOL.whiteBalance[2]
    );
    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_digicamFlash' }, 0.0);

    mockGl.uniform3f.mockClear();
    mockGl.uniform1f.mockClear();

    // 2. Render with DIRECT FLASH
    renderer.setDigicamProfile('ccd-02');
    renderer.render(mockVideo);

    // DIRECT FLASH has warm flash balance and 1.0 flash profile
    expect(mockGl.uniform3f).toHaveBeenCalledWith(
      { name: 'u_digicamWhiteBalance' },
      CCD_02_FLASH.whiteBalance[0],
      CCD_02_FLASH.whiteBalance[1],
      CCD_02_FLASH.whiteBalance[2]
    );
    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_digicamFlash' }, 1.0);
  });
});
