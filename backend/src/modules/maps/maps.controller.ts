import { Controller, Get, Query } from '@nestjs/common';
import { MapsService } from './maps.service';

@Controller('maps')
export class MapsController {
  constructor(private readonly maps: MapsService) {}

  @Get('places/autocomplete')
  autocomplete(@Query('q') q: string) {
    return this.maps.placesAutocomplete(q ?? '');
  }

  @Get('places/details')
  details(@Query('placeId') placeId: string) {
    return this.maps.placeDetails(placeId);
  }

  @Get('geocode')
  geocode(@Query('address') address: string) {
    return this.maps.geocode(address ?? '');
  }

  @Get('resolve')
  resolve(@Query('url') url: string) {
    return this.maps.resolveUrl(url ?? '');
  }
}
