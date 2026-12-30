import 'reflect-metadata';
import { startGateway } from './app';
import { loadGatewayConfig } from './config';

void startGateway(loadGatewayConfig());
