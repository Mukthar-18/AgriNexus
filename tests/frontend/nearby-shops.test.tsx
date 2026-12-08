// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedLocationProfile, UserProfile } from '../../src/types';

const mapsMocks = vi.hoisted(() => ({
  searchByText: vi.fn(),
  computeRoutes: vi.fn(),
  fitBounds: vi.fn(),
  panTo: vi.fn(),
  setZoom: vi.fn(),
  acquirePreciseGpsPosition: vi.fn(),
  resolveQueryToLocation: vi.fn(),
  resolveCoordinatesToLocation: vi.fn(),
}));

vi.mock('@vis.gl/react-google-maps', () => {
  const mockMap = {
    fitBounds: mapsMocks.fitBounds,
    panTo: mapsMocks.panTo,
    setZoom: mapsMocks.setZoom,
  };
  const placesLib = {
    Place: {
      searchByText: mapsMocks.searchByText,
    },
  };
  const routesLib = {
    Route: {
      computeRoutes: mapsMocks.computeRoutes,
    },
  };
  const coreLib = {
    LatLngBounds: class {
      extend() {}
    },
  };
  return {
    APIProvider: ({ children }: { children: React.ReactNode }) => <div data-testid="gmp-provider">{children}</div>,
    Map: ({ children }: { children: React.ReactNode }) => <div data-testid="gmp-map">{children}</div>,
    AdvancedMarker: ({ children }: { children?: React.ReactNode }) => <div data-testid="gmp-marker">{children}</div>,
    Pin: () => null,
    InfoWindow: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
    useMap: () => mockMap,
    useMapsLibrary: (name: string) => {
      if (name === 'places') return placesLib;
      if (name === 'routes') return routesLib;
      if (name === 'core') return coreLib;
      return null;
    },
  };
});

vi.mock('../../src/lib/preciseGps', async () => {
  const actual = await vi.importActual<typeof import('../../src/lib/preciseGps')>(
    '../../src/lib/preciseGps'
  );
  return {
    ...actual,
    acquirePreciseGpsPosition: mapsMocks.acquirePreciseGpsPosition,
    resolveQueryToLocation: mapsMocks.resolveQueryToLocation,
    resolveCoordinatesToLocation: mapsMocks.resolveCoordinatesToLocation,
    subscribeGeolocationPermission: vi.fn(() => () => {}),
  };
});

import NearbyShopsView from '../../src/components/NearbyShopsView';

const TEST_USER: UserProfile = {
  id: 1,
  username: 'ramesh_farm',
  full_name: 'Ramesh Reddy',
  state_region: 'Telangana',
  district: 'Warangal',
  farm_size_acres: 4.5,
  preferred_language: 'en',
  is_demo: 0,
};

const VERIFIED_LOCATION: ResolvedLocationProfile = {
  locationLabel: 'Warangal, Telangana',
  cityOrVillage: 'Warangal',
  district: 'Warangal',
  state: 'Telangana',
  country: 'India',
  lat: 17.9689,
  lng: 79.5941,
  accuracyMeters: 25,
  inferredClimateZone: 'Semi-Arid',
  inferredSoilTexture: 'Red Loam',
  inferredWaterAvailability: 'Moderate',
  agroClimaticZone: 'Central Telangana',
  regionalTopCrops: ['Cotton', 'Paddy (Rice)'],
  detectionMethod: 'gps',
};

describe('Frontend — NearbyShopsView (mocked Google Maps SDK & strict GPS)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-browser-maps-key');
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it('searches nearby fertilizer dealers via Places API (New) and computes driving route on selection', async () => {
    const user = userEvent.setup();
    mapsMocks.searchByText.mockResolvedValue({
      places: [
        {
          id: 'place-1',
          displayName: 'Sri Sai Agro Fertilizers',
          formattedAddress: 'Station Road, Warangal, Telangana',
          nationalPhoneNumber: '0870-2421234',
          rating: 4.5,
          userRatingCount: 42,
          location: { lat: () => 17.975, lng: () => 79.601 },
          googleMapsURI: 'https://maps.google.com/?cid=123',
        },
      ],
    });
    mapsMocks.computeRoutes.mockResolvedValue({
      routes: [
        {
          distanceMeters: 2400,
          durationMillis: 420000,
          path: [],
          createPolylines: () => [{ setMap: vi.fn() }],
        },
      ],
    });

    render(
      <NearbyShopsView
        user={TEST_USER}
        verifiedLocation={VERIFIED_LOCATION}
        onLocationVerified={vi.fn()}
      />
    );

    expect(await screen.findByText('Sri Sai Agro Fertilizers')).toBeInTheDocument();
    expect(mapsMocks.searchByText).toHaveBeenCalledWith(
      expect.objectContaining({
        locationBias: expect.objectContaining({
          center: { lat: 17.9689, lng: 79.5941 },
        }),
      })
    );

    // Click dealer card to trigger driving route computation
    await user.click(screen.getByText('Sri Sai Agro Fertilizers'));
    await waitFor(() => {
      expect(mapsMocks.computeRoutes).toHaveBeenCalledTimes(1);
    });
  });

  it('dispatches gmp-quota-exceeded event and renders error when Places search hits RESOURCE_EXHAUSTED', async () => {
    const quotaSpy = vi.fn();
    window.addEventListener('gmp-quota-exceeded', quotaSpy);
    mapsMocks.searchByText.mockRejectedValue(new Error('RESOURCE_EXHAUSTED: Quota exceeded'));

    try {
      render(
        <NearbyShopsView
          user={TEST_USER}
          verifiedLocation={VERIFIED_LOCATION}
          onLocationVerified={vi.fn()}
        />
      );

      expect(
        await screen.findByText(/Could not load nearby fertilizer dealers from Google Maps right now/i)
      ).toBeInTheDocument();
      expect(quotaSpy).toHaveBeenCalled();
    } finally {
      window.removeEventListener('gmp-quota-exceeded', quotaSpy);
    }
  });

  it('shows clear GPS error without guessing a location when Auto Detect fails and allows manual village lookup', async () => {
    const user = userEvent.setup();
    const onLocationVerified = vi.fn();

    mapsMocks.acquirePreciseGpsPosition.mockRejectedValueOnce({
      code: 'permission_denied',
      message: 'Location permission was denied.',
      guidance: 'Allow location permission in browser settings.',
      attemptsMade: 1,
    });

    mapsMocks.resolveQueryToLocation.mockResolvedValueOnce({
      location: { ...VERIFIED_LOCATION, detectionMethod: 'manual_search', accuracyMeters: null },
      suggestions: [],
    });

    render(
      <NearbyShopsView
        user={TEST_USER}
        verifiedLocation={null}
        onLocationVerified={onLocationVerified}
      />
    );

    await user.click(screen.getByRole('button', { name: /Auto Detect/i }));
    expect(await screen.findByText(/Location permission/i)).toBeInTheDocument();
    expect(onLocationVerified).not.toHaveBeenCalled();

    // Manual lookup backup works
    const manualInput = screen.getByPlaceholderText(/Enter your village, city, or district/i);
    await user.type(manualInput, 'Warangal{enter}');
    await waitFor(() => {
      expect(onLocationVerified).toHaveBeenCalledWith(
        expect.objectContaining({ cityOrVillage: 'Warangal', detectionMethod: 'manual_search' })
      );
    });
  });
});
