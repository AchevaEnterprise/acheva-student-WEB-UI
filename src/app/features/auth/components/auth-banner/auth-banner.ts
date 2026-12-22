import { Component, input, inject } from '@angular/core';
import { Svg } from '../../../../shared/svg/svg';
import { BrandService } from '../../../../core/brand/brand.service';
import { BrandLogo } from '../../../../shared/brand-logo/brand-logo';

@Component({
  selector: 'app-auth-banner',
  imports: [BrandLogo, Svg],
  templateUrl: './auth-banner.html',
  styleUrl: './auth-banner.scss',
})
export class AuthBanner {
  protected readonly brand = inject(BrandService);
  title = input<string>('');
  description = input<string>('');
}
