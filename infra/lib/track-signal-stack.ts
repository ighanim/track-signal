import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import { Construct } from 'constructs';
import * as path from 'path';

export class TrackSignalStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // DynamoDB Table - Single-table design
    const table = new dynamodb.Table(this, 'TrackSignalTable', {
      tableName: 'TrackSignalTable',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // GSI1 - List all trips sorted by date
    table.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // IngestLambda - Batch measurement writes
    const ingestLambda = new lambda.Function(this, 'IngestLambda', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'handler.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '..', 'lambda', 'ingest')),
      environment: {
        TABLE_NAME: table.tableName,
      },
      timeout: cdk.Duration.seconds(30),
      memorySize: 256,
    });

    // QueryLambda - Trip/measurement retrieval
    const queryLambda = new lambda.Function(this, 'QueryLambda', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'handler.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '..', 'lambda', 'query')),
      environment: {
        TABLE_NAME: table.tableName,
      },
      timeout: cdk.Duration.seconds(30),
      memorySize: 256,
    });

    // Grant DynamoDB read/write permissions to both Lambdas
    table.grantReadWriteData(ingestLambda);
    table.grantReadWriteData(queryLambda);

    // SpeedTestLambda - Network speed measurement endpoint
    const speedTestLambda = new lambda.Function(this, 'SpeedTestLambda', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'handler.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '..', 'lambda', 'speedtest')),
      timeout: cdk.Duration.seconds(15),
      memorySize: 256,
    });

    // API Gateway REST API
    const api = new apigateway.RestApi(this, 'TrackSignalApi', {
      restApiName: 'TrackSignal API',
      description: 'TrackSignal backend API for signal measurement data',
      deployOptions: {
        stageName: 'prod',
      },
    });

    // API Key and Usage Plan
    const apiKey = new apigateway.ApiKey(this, 'TrackSignalApiKey', {
      apiKeyName: 'TrackSignalApiKey',
      description: 'API key for TrackSignal client',
    });

    const usagePlan = new apigateway.UsagePlan(this, 'TrackSignalUsagePlan', {
      name: 'TrackSignalUsagePlan',
      description: 'Usage plan for TrackSignal API',
      apiStages: [
        {
          api,
          stage: api.deploymentStage,
        },
      ],
    });

    usagePlan.addApiKey(apiKey);

    // Lambda integrations
    const ingestIntegration = new apigateway.LambdaIntegration(ingestLambda);
    const queryIntegration = new apigateway.LambdaIntegration(queryLambda);

    // Routes
    // POST /measurements → IngestLambda
    const measurements = api.root.addResource('measurements');
    measurements.addMethod('POST', ingestIntegration, {
      apiKeyRequired: true,
    });

    // GET /trips → QueryLambda
    const trips = api.root.addResource('trips');
    trips.addMethod('GET', queryIntegration, {
      apiKeyRequired: true,
    });

    // GET /trips/{tripId}/measurements → QueryLambda
    const tripById = trips.addResource('{tripId}');
    const tripMeasurements = tripById.addResource('measurements');
    tripMeasurements.addMethod('GET', queryIntegration, {
      apiKeyRequired: true,
    });

    // Speed test routes (no API key required — public for client speed testing)
    const speedTestIntegration = new apigateway.LambdaIntegration(speedTestLambda);
    const speedtest = api.root.addResource('speedtest');
    const ping = speedtest.addResource('ping');
    ping.addMethod('GET', speedTestIntegration);
    const download = speedtest.addResource('download');
    download.addMethod('GET', speedTestIntegration);
    const upload = speedtest.addResource('upload');
    upload.addMethod('POST', speedTestIntegration);
    // CORS preflight
    speedtest.addCorsPreflight({ allowOrigins: ['*'], allowMethods: ['GET', 'POST', 'OPTIONS'], allowHeaders: ['Content-Type'] });
    ping.addCorsPreflight({ allowOrigins: ['*'], allowMethods: ['GET', 'OPTIONS'] });
    download.addCorsPreflight({ allowOrigins: ['*'], allowMethods: ['GET', 'OPTIONS'] });
    upload.addCorsPreflight({ allowOrigins: ['*'], allowMethods: ['POST', 'OPTIONS'], allowHeaders: ['Content-Type'] });

    // Outputs
    new cdk.CfnOutput(this, 'ApiUrl', {
      value: api.url,
      description: 'TrackSignal API URL',
    });

    new cdk.CfnOutput(this, 'ApiKeyId', {
      value: apiKey.keyId,
      description: 'API Key ID (retrieve value from AWS Console)',
    });

    new cdk.CfnOutput(this, 'TableName', {
      value: table.tableName,
      description: 'DynamoDB table name',
    });

    // --- S3 + CloudFront for Frontend PWA ---

    // S3 bucket for static site hosting
    const siteBucket = new s3.Bucket(this, 'TrackSignalSiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // CloudFront distribution
    const distribution = new cloudfront.Distribution(this, 'TrackSignalDistribution', {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
      },
      defaultRootObject: 'index.html',
      errorResponses: [
        {
          httpStatus: 403,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: cdk.Duration.minutes(5),
        },
        {
          httpStatus: 404,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: cdk.Duration.minutes(5),
        },
      ],
    });

    // Deploy built frontend to S3
    new s3deploy.BucketDeployment(this, 'TrackSignalSiteDeployment', {
      sources: [s3deploy.Source.asset(path.join(__dirname, '..', '..', 'dist'))],
      destinationBucket: siteBucket,
      distribution,
      distributionPaths: ['/*'],
    });

    new cdk.CfnOutput(this, 'SiteUrl', {
      value: `https://${distribution.distributionDomainName}`,
      description: 'TrackSignal PWA URL (CloudFront)',
    });

    new cdk.CfnOutput(this, 'BucketName', {
      value: siteBucket.bucketName,
      description: 'S3 bucket for frontend assets',
    });
  }
}
