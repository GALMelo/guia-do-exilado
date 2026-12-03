import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './web/app.config';
import { App } from './web/app';

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
