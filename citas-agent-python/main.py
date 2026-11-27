import uvicorn
from config.settings import settings

if __name__ == "__main__":
    uvicorn.run(
        "api_server:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=False
    )
