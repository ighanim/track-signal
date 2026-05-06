#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { TrackSignalStack } from '../lib/track-signal-stack';

const app = new cdk.App();
new TrackSignalStack(app, 'TrackSignalStack', {
  description: 'TrackSignal backend infrastructure - API Gateway, Lambda, DynamoDB',
});
