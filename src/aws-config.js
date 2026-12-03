

// 您的 AWS Cognito 配置 (适用于 Amplify v6+)
const awsOutputs = {
  Auth: {
    Cognito: {
      userPoolId: import.meta.env.VITE_USER_POOL_ID,
      userPoolClientId: import.meta.env.VITE_USER_POOL_CLIENT_ID,
      region: 'ap-southeast-2',
      signUpAttributes: ['EMAIL'],
      verificationMechanisms: ['EMAIL'],
      // 移除 identityPoolId，因为我们不再使用 Identity Pool
    },
  },
  API: {
    GraphQL: {
      endpoint: import.meta.env.VITE_GRAPHQL_ENDPOINT,
      region: 'ap-southeast-2',
      defaultAuthMode: 'userPool', // 或 'apiKey' 等
      apiKey: import.meta.env.VITE_APPSYNC_API_KEY, // API Key for unauthenticated access (e.g., registerWaiter)
    },
  },
  // Storage 配置已移除，因为文件上传现在通过 eMenu-backend 的 Lambda 函数处理
};

export default awsOutputs;

